import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CatalogData,
  CatalogTool,
  RadarItem,
  UserToolPreferences
} from '../../src/shared/types';

export interface PersistedState {
  settings: AppSettings;
  apiKeyEncrypted?: string;
  apiKeyPlainFallback?: string;
  preferences: UserToolPreferences;
  cachedCatalog?: CatalogData;
  newToolIds: string[];
  radarItems: RadarItem[];
  lastRadarSyncAt: string | null;
  lastCatalogCheckAt: string | null;
  claimedPerks: Record<string, string>;
  lastMonthlyReminderMonth?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  ultraTier: 'ultra-20x',
  theme: 'dark',
  fontSize: 'medium',
  chromeProfile: 'Default',
  defaultWebMode: 'chrome-app',
  geminiModel: 'gemini-3.8-flash',
  radarAutoSyncMinutes: 60,
  notifyLevel: 'high',
  githubOwner: 'zqsbdks',
  githubRepo: 'google-ultra-hub',
  githubBranch: 'main',
  customCatalogUrl: '',
  globalShortcut: 'Alt+G',
  closeToTray: true,
  launchAtStartup: false,
  disabledFeedIds: ['workspace-updates', 'youtube-blog']
};

export const DEFAULT_PREFERENCES: UserToolPreferences = {
  favorites: ['gemini-app', 'google-antigravity', 'gemini-notebook', 'google-flow', 'google-ai-studio'],
  hiddenIds: [],
  launchModeOverrides: {},
  customLocalPaths: {},
  customTools: []
};

export class StateStore {
  private stateFilePath: string;
  private builtinCatalogPath: string;
  private state: PersistedState;

  constructor(userDataDir?: string, builtinCatalogPath?: string) {
    const baseDir = userDataDir ?? app.getPath('userData');
    fs.mkdirSync(baseDir, { recursive: true });
    this.stateFilePath = path.join(baseDir, 'state.json');

    this.builtinCatalogPath =
      builtinCatalogPath ?? this.resolveBuiltinCatalogPath();

    this.state = this.loadState();
  }

  private resolveBuiltinCatalogPath(): string {
    const candidates = [
      path.join(app.getAppPath(), 'catalog', 'catalog.json'),
      path.join(process.cwd(), 'catalog', 'catalog.json')
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return candidates[0];
  }

  private loadBuiltinCatalog(): CatalogData {
    const raw = fs.readFileSync(this.builtinCatalogPath, 'utf-8');
    return JSON.parse(raw) as CatalogData;
  }

  private loadState(): PersistedState {
    if (!fs.existsSync(this.stateFilePath)) {
      return {
        settings: { ...DEFAULT_SETTINGS },
        preferences: { ...DEFAULT_PREFERENCES },
        newToolIds: [],
        radarItems: [],
        lastRadarSyncAt: null,
        lastCatalogCheckAt: null,
        claimedPerks: {}
      };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8')) as Partial<PersistedState>;
      return {
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        apiKeyEncrypted: parsed.apiKeyEncrypted,
        apiKeyPlainFallback: parsed.apiKeyPlainFallback,
        preferences: {
          ...DEFAULT_PREFERENCES,
          ...(parsed.preferences ?? {}),
          favorites: parsed.preferences?.favorites ?? DEFAULT_PREFERENCES.favorites,
          hiddenIds: parsed.preferences?.hiddenIds ?? [],
          launchModeOverrides: parsed.preferences?.launchModeOverrides ?? {},
          customLocalPaths: parsed.preferences?.customLocalPaths ?? {},
          customTools: parsed.preferences?.customTools ?? []
        },
        cachedCatalog: parsed.cachedCatalog,
        newToolIds: parsed.newToolIds ?? [],
        radarItems: parsed.radarItems ?? [],
        lastRadarSyncAt: parsed.lastRadarSyncAt ?? null,
        lastCatalogCheckAt: parsed.lastCatalogCheckAt ?? null,
        claimedPerks: parsed.claimedPerks ?? {},
        lastMonthlyReminderMonth: parsed.lastMonthlyReminderMonth
      };
    } catch {
      return {
        settings: { ...DEFAULT_SETTINGS },
        preferences: { ...DEFAULT_PREFERENCES },
        newToolIds: [],
        radarItems: [],
        lastRadarSyncAt: null,
        lastCatalogCheckAt: null,
        claimedPerks: {}
      };
    }
  }

  public save(): void {
    const tmp = `${this.stateFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmp, this.stateFilePath);
  }

  public getState(): PersistedState {
    return this.state;
  }

  public getCatalog(): CatalogData {
    const builtin = this.loadBuiltinCatalog();
    const cached = this.state.cachedCatalog;
    if (!cached) {
      return builtin;
    }
    // Prefer whichever has a newer catalogVersion
    if (cached.catalogVersion >= builtin.catalogVersion) {
      return cached;
    }
    return builtin;
  }

  public getAllTools(): CatalogTool[] {
    const catalog = this.getCatalog();
    const newSet = new Set(this.state.newToolIds);
    const builtinTools = catalog.tools.map((tool) => ({
      ...tool,
      isNew: newSet.has(tool.id)
    }));
    return [...builtinTools, ...this.state.preferences.customTools];
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    this.save();
    return this.state.settings;
  }

  public setApiKey(apiKey: string): void {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      delete this.state.apiKeyEncrypted;
      delete this.state.apiKeyPlainFallback;
      this.save();
      return;
    }

    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(trimmed);
      this.state.apiKeyEncrypted = buf.toString('base64');
      delete this.state.apiKeyPlainFallback;
    } else {
      this.state.apiKeyPlainFallback = trimmed;
    }
    this.save();
  }

  public getApiKey(): string {
    if (this.state.apiKeyEncrypted && safeStorage && safeStorage.isEncryptionAvailable()) {
      try {
        return safeStorage.decryptString(Buffer.from(this.state.apiKeyEncrypted, 'base64'));
      } catch {
        return '';
      }
    }
    return this.state.apiKeyPlainFallback ?? '';
  }

  public getApiKeyPreview(): string {
    const key = this.getApiKey();
    if (!key) return '';
    if (key.length <= 10) return '****';
    return `${key.slice(0, 6)}••••${key.slice(-4)}`;
  }

  public toggleFavorite(toolId: string): UserToolPreferences {
    const favs = new Set(this.state.preferences.favorites);
    if (favs.has(toolId)) {
      favs.delete(toolId);
    } else {
      favs.add(toolId);
    }
    this.state.preferences.favorites = [...favs];
    this.save();
    return this.state.preferences;
  }

  public toggleHidden(toolId: string): UserToolPreferences {
    const hidden = new Set(this.state.preferences.hiddenIds);
    if (hidden.has(toolId)) {
      hidden.delete(toolId);
    } else {
      hidden.add(toolId);
    }
    this.state.preferences.hiddenIds = [...hidden];
    this.save();
    return this.state.preferences;
  }

  public setToolLaunchMode(toolId: string, mode: UserToolPreferences['launchModeOverrides'][string]): UserToolPreferences {
    this.state.preferences.launchModeOverrides[toolId] = mode;
    this.save();
    return this.state.preferences;
  }

  public setToolLocalPath(toolId: string, exePath: string): UserToolPreferences {
    if (exePath.trim()) {
      this.state.preferences.customLocalPaths[toolId] = exePath.trim();
    } else {
      delete this.state.preferences.customLocalPaths[toolId];
    }
    this.save();
    return this.state.preferences;
  }

  public upsertCustomTool(tool: CatalogTool): UserToolPreferences {
    const customTool: CatalogTool = { ...tool, isCustom: true };
    const idx = this.state.preferences.customTools.findIndex((t) => t.id === customTool.id);
    if (idx >= 0) {
      this.state.preferences.customTools[idx] = customTool;
    } else {
      this.state.preferences.customTools.unshift(customTool);
    }
    this.save();
    return this.state.preferences;
  }

  public deleteCustomTool(toolId: string): UserToolPreferences {
    this.state.preferences.customTools = this.state.preferences.customTools.filter((t) => t.id !== toolId);
    this.state.preferences.favorites = this.state.preferences.favorites.filter((id) => id !== toolId);
    this.state.preferences.hiddenIds = this.state.preferences.hiddenIds.filter((id) => id !== toolId);
    delete this.state.preferences.customLocalPaths[toolId];
    delete this.state.preferences.launchModeOverrides[toolId];
    this.save();
    return this.state.preferences;
  }

  public clearNewToolBadge(toolId?: string): string[] {
    if (toolId) {
      this.state.newToolIds = this.state.newToolIds.filter((id) => id !== toolId);
    } else {
      this.state.newToolIds = [];
    }
    this.save();
    return this.state.newToolIds;
  }

  public togglePerkClaimed(perkId: string, periodKey: string): Record<string, string> {
    if (this.state.claimedPerks[perkId] === periodKey) {
      delete this.state.claimedPerks[perkId];
    } else {
      this.state.claimedPerks[perkId] = periodKey;
    }
    this.save();
    return this.state.claimedPerks;
  }
}
