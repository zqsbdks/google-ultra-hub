import { shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CatalogTool,
  ChromeDetectionInfo,
  ChromeProfileInfo,
  DetectedAppStatus,
  LaunchResult,
  PreferredLaunchMode,
  UserToolPreferences
} from '../../src/shared/types';

export function expandWinEnv(rawPath: string): string {
  return rawPath.replace(/%([^%]+)%/g, (_, key: string) => {
    return process.env[key] ?? `%${key}%`;
  });
}

function resolveWildcardPath(patternPath: string): string | undefined {
  const expanded = expandWinEnv(patternPath);
  if (!expanded.includes('*')) {
    return fs.existsSync(expanded) ? expanded : undefined;
  }
  const parts = expanded.split('*');
  if (parts.length !== 2) return undefined;
  const dirBefore = path.dirname(parts[0] + 'x');
  const suffix = parts[1].replace(/^[\\/]/, '');
  if (!fs.existsSync(dirBefore)) return undefined;
  try {
    const entries = fs.readdirSync(dirBefore, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const candidate = path.join(dirBefore, entry.name, suffix);
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function detectChromeAndProfiles(): ChromeDetectionInfo {
  const chromeCandidates = [
    '%PROGRAMFILES%\\Google\\Chrome\\Application\\chrome.exe',
    '%PROGRAMFILES(X86)%\\Google\\Chrome\\Application\\chrome.exe',
    '%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe'
  ];
  const edgeCandidates = [
    '%PROGRAMFILES(X86)%\\Microsoft\\Edge\\Application\\msedge.exe',
    '%PROGRAMFILES%\\Microsoft\\Edge\\Application\\msedge.exe'
  ];

  const chromePath = chromeCandidates.map(expandWinEnv).find((p) => fs.existsSync(p));
  const edgePath = edgeCandidates.map(expandWinEnv).find((p) => fs.existsSync(p));

  const profiles: ChromeProfileInfo[] = [];
  const localStatePath = expandWinEnv('%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Local State');
  if (fs.existsSync(localStatePath)) {
    try {
      const data = JSON.parse(fs.readFileSync(localStatePath, 'utf-8')) as {
        profile?: {
          info_cache?: Record<
            string,
            { name?: string; user_name?: string; gaia_name?: string }
          >;
        };
      };
      const infoCache = data.profile?.info_cache ?? {};
      for (const [directory, info] of Object.entries(infoCache)) {
        profiles.push({
          directory,
          name: info.name || info.gaia_name || directory,
          email: info.user_name || undefined
        });
      }
    } catch {
      // Ignore malformed Local State
    }
  }

  if (profiles.length === 0) {
    profiles.push({ directory: 'Default', name: '默认配置文件 (Default)' });
  }

  return { chromePath, edgePath, profiles };
}

interface StartMenuLink {
  fileName: string;
  fullPath: string;
  target?: string;
}

function collectStartMenuLinks(): StartMenuLink[] {
  const roots = [
    expandWinEnv('%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs'),
    expandWinEnv('%PROGRAMDATA%\\Microsoft\\Windows\\Start Menu\\Programs')
  ];
  const results: StartMenuLink[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 3 || !fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.lnk')) {
        let target: string | undefined;
        try {
          if (typeof shell?.readShortcutLink === 'function') {
            const details = shell.readShortcutLink(fullPath);
            if (details?.target && fs.existsSync(details.target)) {
              target = details.target;
            }
          }
        } catch {
          target = undefined;
        }
        results.push({
          fileName: entry.name,
          fullPath,
          target
        });
      }
    }
  };

  for (const root of roots) {
    walk(root, 0);
  }
  return results;
}

export function scanLocalApps(
  tools: CatalogTool[],
  customLocalPaths: Record<string, string>
): Record<string, DetectedAppStatus> {
  const startLinks = collectStartMenuLinks();
  const statusMap: Record<string, DetectedAppStatus> = {};

  for (const tool of tools) {
    if (tool.launchKind === 'web') {
      continue;
    }

    const userOverride = customLocalPaths[tool.id];
    if (userOverride && fs.existsSync(userOverride)) {
      statusMap[tool.id] = {
        installed: true,
        exePath: userOverride,
        source: 'custom'
      };
      continue;
    }

    if (tool.localExePath && fs.existsSync(tool.localExePath)) {
      statusMap[tool.id] = {
        installed: true,
        exePath: tool.localExePath,
        source: 'custom'
      };
      continue;
    }

    let foundPath: string | undefined;
    let foundSource: DetectedAppStatus['source'];

    for (const candidate of tool.localCandidates?.paths ?? []) {
      const resolved = resolveWildcardPath(candidate);
      if (resolved) {
        foundPath = resolved;
        foundSource = 'path';
        break;
      }
    }

    if (!foundPath && tool.localCandidates?.startMenuPatterns?.length) {
      const patterns = tool.localCandidates.startMenuPatterns.map((p) => p.toLowerCase());
      const exeNames = (tool.localCandidates.exeNames ?? []).map((e) => e.toLowerCase());

      for (const link of startLinks) {
        const lowerName = link.fileName.toLowerCase();
        const nameMatched = patterns.some((p) => lowerName === p || lowerName.includes(p.replace('.lnk', '')));
        const targetMatched = link.target
          ? exeNames.some((exe) => path.basename(link.target!).toLowerCase() === exe)
          : false;

        if (nameMatched || targetMatched) {
          foundPath = link.target ?? link.fullPath;
          foundSource = 'start-menu';
          break;
        }
      }
    }

    statusMap[tool.id] = foundPath
      ? { installed: true, exePath: foundPath, source: foundSource }
      : { installed: false };
  }

  return statusMap;
}

export function resolveEffectiveLaunchMode(
  tool: CatalogTool,
  prefs: UserToolPreferences,
  settings: AppSettings,
  detected?: DetectedAppStatus
): 'local' | 'chrome-app' | 'browser' {
  const override: PreferredLaunchMode = prefs.launchModeOverrides[tool.id] ?? 'auto';
  if (override !== 'auto') {
    if (override === 'local' && !detected?.installed && tool.url) {
      return settings.defaultWebMode;
    }
    return override;
  }

  if (tool.launchKind === 'local') {
    return 'local';
  }
  if (tool.launchKind === 'hybrid') {
    return detected?.installed ? 'local' : settings.defaultWebMode;
  }
  return settings.defaultWebMode;
}

export async function launchTool(
  tool: CatalogTool,
  mode: 'local' | 'chrome-app' | 'browser',
  settings: AppSettings,
  chromeInfo: ChromeDetectionInfo,
  detected?: DetectedAppStatus
): Promise<LaunchResult> {
  if (mode === 'local') {
    const exePath = detected?.exePath ?? tool.localExePath;
    if (!exePath || !fs.existsSync(exePath)) {
      return {
        ok: false,
        modeUsed: 'local',
        error: '未在本机找到该客户端程序，请点击卡片上的「绑定本地程序」或前往官网下载。'
      };
    }
    const errMsg = await shell.openPath(exePath);
    if (errMsg) {
      return { ok: false, modeUsed: 'local', target: exePath, error: errMsg };
    }
    return { ok: true, modeUsed: 'local', target: exePath };
  }

  const targetUrl = tool.url || tool.downloadUrl;
  if (!targetUrl) {
    return { ok: false, modeUsed: mode, error: '该应用没有配置网页地址。' };
  }

  if (mode === 'chrome-app') {
    const browserExe = chromeInfo.chromePath || chromeInfo.edgePath;
    if (browserExe && fs.existsSync(browserExe)) {
      const args: string[] = [];
      if (chromeInfo.chromePath === browserExe && settings.chromeProfile) {
        args.push(`--profile-directory=${settings.chromeProfile}`);
      }
      args.push(`--app=${targetUrl}`);
      const child = spawn(browserExe, args, {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
      return { ok: true, modeUsed: 'chrome-app', target: targetUrl };
    }
  }

  await shell.openExternal(targetUrl);
  return { ok: true, modeUsed: 'browser', target: targetUrl };
}
