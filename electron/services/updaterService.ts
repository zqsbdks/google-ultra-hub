import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type {
  AppSettings,
  AppUpdateState,
  CatalogData,
  CatalogUpdateResult
} from '../../src/shared/types';

export function buildCatalogFeedUrl(settings: AppSettings): string | null {
  if (settings.customCatalogUrl.trim()) {
    return settings.customCatalogUrl.trim();
  }
  const owner = settings.githubOwner.trim();
  const repo = settings.githubRepo.trim();
  const branch = settings.githubBranch.trim() || 'main';
  if (!owner || !repo) {
    return null;
  }
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/${encodeURIComponent(branch)}/catalog/catalog.json`;
}

export function mergeCatalogPreservingUser(
  currentCatalog: CatalogData,
  remoteCatalog: CatalogData
): { merged: CatalogData; addedToolIds: string[]; addedToolNames: string[] } {
  const existingIds = new Set(currentCatalog.tools.map((t) => t.id));
  const addedToolIds: string[] = [];
  const addedToolNames: string[] = [];

  for (const tool of remoteCatalog.tools) {
    if (!existingIds.has(tool.id)) {
      addedToolIds.push(tool.id);
      addedToolNames.push(tool.name);
    }
  }

  const merged: CatalogData = {
    schemaVersion: remoteCatalog.schemaVersion ?? currentCatalog.schemaVersion,
    catalogVersion: remoteCatalog.catalogVersion,
    updatedAt: remoteCatalog.updatedAt || new Date().toISOString(),
    tools: remoteCatalog.tools,
    feeds: remoteCatalog.feeds?.length ? remoteCatalog.feeds : currentCatalog.feeds,
    monthlyPerks: remoteCatalog.monthlyPerks?.length
      ? remoteCatalog.monthlyPerks
      : currentCatalog.monthlyPerks
  };

  return { merged, addedToolIds, addedToolNames };
}

export async function checkCatalogUpdate(
  currentCatalog: CatalogData,
  settings: AppSettings
): Promise<{ result: CatalogUpdateResult; mergedCatalog?: CatalogData; addedIds: string[] }> {
  const feedUrl = buildCatalogFeedUrl(settings);
  if (!feedUrl) {
    return {
      result: {
        updated: false,
        previousVersion: currentCatalog.catalogVersion,
        currentVersion: currentCatalog.catalogVersion,
        addedTools: [],
        message: '尚未配置 GitHub 仓库（owner / repo），当前使用本地内置全家桶清单。'
      },
      addedIds: []
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${feedUrl}?t=${Date.now()}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'GoogleUltraHub/1.0' }
    });
    if (!res.ok) {
      return {
        result: {
          updated: false,
          previousVersion: currentCatalog.catalogVersion,
          currentVersion: currentCatalog.catalogVersion,
          addedTools: [],
          message: `拉取云端清单失败（HTTP ${res.status}），请确认仓库路径与 catalog/catalog.json 是否存在。`
        },
        addedIds: []
      };
    }

    const remote = (await res.json()) as CatalogData;
    if (!remote || !Array.isArray(remote.tools) || !remote.catalogVersion) {
      return {
        result: {
          updated: false,
          previousVersion: currentCatalog.catalogVersion,
          currentVersion: currentCatalog.catalogVersion,
          addedTools: [],
          message: '云端 catalog.json 格式无效，已忽略。'
        },
        addedIds: []
      };
    }

    const { merged, addedToolIds, addedToolNames } = mergeCatalogPreservingUser(
      currentCatalog,
      remote
    );

    const versionChanged = remote.catalogVersion !== currentCatalog.catalogVersion;
    const hasChanges = versionChanged || addedToolIds.length > 0;

    return {
      result: {
        updated: hasChanges,
        previousVersion: currentCatalog.catalogVersion,
        currentVersion: remote.catalogVersion,
        addedTools: addedToolNames,
        message: hasChanges
          ? `已热更新至清单版本 ${remote.catalogVersion}${
              addedToolNames.length ? `，新增：${addedToolNames.join('、')}` : ''
            }`
          : `当前清单已是最新版本（${currentCatalog.catalogVersion}）。`
      },
      mergedCatalog: hasChanges ? merged : undefined,
      addedIds: addedToolIds
    };
  } catch (err) {
    return {
      result: {
        updated: false,
        previousVersion: currentCatalog.catalogVersion,
        currentVersion: currentCatalog.catalogVersion,
        addedTools: [],
        message: `检查目录热更新出错：${err instanceof Error ? err.message : String(err)}`
      },
      addedIds: []
    };
  } finally {
    clearTimeout(timer);
  }
}

export class AppUpdaterController {
  private state: AppUpdateState;
  private onChange: (state: AppUpdateState) => void;
  private listenersRegistered = false;

  constructor(onChange: (state: AppUpdateState) => void) {
    this.onChange = onChange;
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion(),
      isPackaged: app.isPackaged
    };
  }

  public getState(): AppUpdateState {
    return this.state;
  }

  private setState(patch: Partial<AppUpdateState>): AppUpdateState {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
    return this.state;
  }

  private ensureListeners(): void {
    if (this.listenersRegistered) return;
    this.listenersRegistered = true;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.setState({ status: 'checking', message: '正在连接 GitHub Releases 检查软件版本...' });
    });

    autoUpdater.on('update-available', (info) => {
      this.setState({
        status: 'available',
        availableVersion: info.version,
        releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
        message: `发现新版本 v${info.version}，点击「下载更新」即可自动获取安装。`
      });
    });

    autoUpdater.on('update-not-available', () => {
      this.setState({
        status: 'not-available',
        message: `当前软件已是最新版本 (v${app.getVersion()})。`
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.setState({
        status: 'downloading',
        progressPercent: Math.round(progress.percent),
        message: `正在下载更新包 (${Math.round(progress.percent)}%)...`
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        availableVersion: info.version,
        progressPercent: 100,
        message: `v${info.version} 已下载就绪，点击「立即重启并更新」完成安装。`
      });
    });

    autoUpdater.on('error', (err) => {
      this.setState({
        status: 'error',
        message: `检查更新失败：${err?.message || String(err)}`
      });
    });
  }

  public async checkForUpdates(settings: AppSettings): Promise<AppUpdateState> {
    const owner = settings.githubOwner.trim();
    const repo = settings.githubRepo.trim();

    if (!owner || !repo) {
      return this.setState({
        status: 'idle',
        message: '请先在下方填写你的 GitHub 用户名和仓库名（owner / repo）。'
      });
    }

    if (app.isPackaged) {
      this.ensureListeners();
      try {
        autoUpdater.setFeedURL({
          provider: 'github',
          owner,
          repo
        });
        await autoUpdater.checkForUpdates();
        return this.state;
      } catch (err) {
        return this.setState({
          status: 'error',
          message: `触发更新检查失败：${err instanceof Error ? err.message : String(err)}`
        });
      }
    }

    // Dev mode fallback: query GitHub Releases REST API cleanly without electron-updater app-update.yml error
    this.setState({ status: 'checking', message: '正在从 GitHub Releases 查询最新版本...' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
          repo
        )}/releases/latest`,
        {
          signal: controller.signal,
          headers: {
            'User-Agent': 'GoogleUltraHub/1.0',
            Accept: 'application/vnd.github+json'
          }
        }
      );

      if (res.status === 404) {
        return this.setState({
          status: 'not-available',
          message: `已连接仓库 ${owner}/${repo}，目前暂无已发布的 GitHub Release（当前运行版本 v${app.getVersion()}）。`
        });
      }
      if (!res.ok) {
        return this.setState({
          status: 'error',
          message: `GitHub API 返回 HTTP ${res.status}。`
        });
      }

      const release = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
      };
      const latestTag = (release.tag_name || '').replace(/^v/i, '');
      const current = app.getVersion().replace(/^v/i, '');

      if (latestTag && latestTag !== current) {
        return this.setState({
          status: 'available',
          availableVersion: latestTag,
          releaseUrl: release.html_url,
          releaseNotes: release.body,
          message: `发现 GitHub 新版本 v${latestTag}（当前处于开发运行模式，可前往 Release 页面下载安装包）。`
        });
      }
      return this.setState({
        status: 'not-available',
        message: `已是最新版本 (v${current})。`
      });
    } catch (err) {
      return this.setState({
        status: 'error',
        message: `查询 GitHub Releases 失败：${err instanceof Error ? err.message : String(err)}`
      });
    } finally {
      clearTimeout(timer);
    }
  }

  public async downloadUpdate(): Promise<AppUpdateState> {
    if (!app.isPackaged) {
      return this.state;
    }
    this.ensureListeners();
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      this.setState({
        status: 'error',
        message: `下载更新失败：${err instanceof Error ? err.message : String(err)}`
      });
    }
    return this.state;
  }

  public installAndRestart(): void {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  }
}
