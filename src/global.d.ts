import type {
  AppSettings,
  AppUpdateState,
  BootstrapPayload,
  CatalogTool,
  CatalogUpdateResult,
  ChromeDetectionInfo,
  DetectedAppStatus,
  LaunchResult,
  ModelListResult,
  PreferredLaunchMode,
  RadarItem,
  RadarRefreshResult,
  UserToolPreferences
} from './shared/types';

export interface UltraHubApi {
  bootstrap: () => Promise<BootstrapPayload>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  setApiKey: (apiKey: string) => Promise<{ hasApiKey: boolean; apiKeyPreview: string }>;
  testGeminiModels: (apiKey?: string) => Promise<ModelListResult>;
  scanLocalApps: () => Promise<{
    detectedApps: Record<string, DetectedAppStatus>;
    chromeInfo: ChromeDetectionInfo;
  }>;
  launchTool: (
    toolId: string,
    overrideMode?: 'local' | 'chrome-app' | 'browser'
  ) => Promise<LaunchResult>;
  openExternalUrl: (url: string, useChromeApp?: boolean) => Promise<LaunchResult>;
  pickLocalExecutable: () => Promise<string | null>;
  toggleFavorite: (toolId: string) => Promise<UserToolPreferences>;
  toggleHidden: (toolId: string) => Promise<UserToolPreferences>;
  setToolLaunchMode: (toolId: string, mode: PreferredLaunchMode) => Promise<UserToolPreferences>;
  setToolLocalPath: (
    toolId: string,
    exePath: string
  ) => Promise<{
    preferences: UserToolPreferences;
    detectedApps: Record<string, DetectedAppStatus>;
  }>;
  upsertCustomTool: (tool: CatalogTool) => Promise<{
    preferences: UserToolPreferences;
    detectedApps: Record<string, DetectedAppStatus>;
  }>;
  deleteCustomTool: (toolId: string) => Promise<UserToolPreferences>;
  clearNewToolBadge: (toolId?: string) => Promise<string[]>;
  refreshRadar: (options?: { summarize?: boolean }) => Promise<RadarRefreshResult>;
  summarizeUnreadRadar: () => Promise<{
    ok: boolean;
    summarized: number;
    items: RadarItem[];
    usedModel?: string;
    switchedFromModel?: string;
    warning?: string;
    error?: string;
  }>;
  summarizeSingleRadarItem: (itemId: string) => Promise<{
    ok: boolean;
    items: RadarItem[];
    usedModel?: string;
    switchedFromModel?: string;
    error?: string;
  }>;
  markRadarRead: (itemId?: string) => Promise<RadarItem[]>;
  togglePerkClaimed: (perkId: string, periodKey: string) => Promise<Record<string, string>>;
  checkCatalogUpdate: () => Promise<{
    result: CatalogUpdateResult;
    catalog?: BootstrapPayload['catalog'];
    newToolIds: string[];
    detectedApps: Record<string, DetectedAppStatus>;
    lastCatalogCheckAt: string;
  }>;
  checkAppUpdate: () => Promise<AppUpdateState>;
  downloadAppUpdate: () => Promise<AppUpdateState>;
  installAppUpdate: () => Promise<void>;
  onNavigateTab: (cb: (tab: 'tools' | 'radar' | 'perks' | 'settings') => void) => () => void;
  onAppUpdateState: (cb: (state: AppUpdateState) => void) => () => void;
  onRadarUpdated: (
    cb: (payload: { items: RadarItem[]; lastRadarSyncAt: string | null }) => void
  ) => () => void;
}

declare global {
  interface Window {
    ultraHub: UltraHubApi;
  }
}

export {};

