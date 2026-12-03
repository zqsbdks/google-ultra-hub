export type ToolCategory =
  | 'ai'
  | 'dev'
  | 'creative'
  | 'workspace'
  | 'lifestyle'
  | 'membership';

export type LaunchKind = 'web' | 'local' | 'hybrid';

export type PreferredLaunchMode = 'auto' | 'local' | 'chrome-app' | 'browser';

export type TierBadge = 'free' | 'ultra-boost' | 'ultra-included';

export type UltraPlanTier = 'ultra-5x' | 'ultra-20x';

export type FontSizePreset = 'small' | 'medium' | 'large' | 'xlarge';

export type NewsTag = 'new-model' | 'ultra-perk' | 'new-tool' | 'general';

export type NewsImportance = 'high' | 'medium' | 'low';

export interface LocalCandidates {
  paths?: string[];
  startMenuPatterns?: string[];
  exeNames?: string[];
}

export interface CatalogTool {
  id: string;
  name: string;
  subtitle: string;
  category: ToolCategory;
  launchKind: LaunchKind;
  url?: string;
  downloadUrl?: string;
  localCandidates?: LocalCandidates;
  localExePath?: string;
  tier: TierBadge;
  ultra5xNote?: string;
  ultra20xNote?: string;
  badge?: string;
  icon: string;
  accentColor: string;
  isCustom?: boolean;
  isNew?: boolean;
}

export interface RssFeedSource {
  id: string;
  name: string;
  url: string;
  category: string;
  enabled: boolean;
}

export interface MonthlyPerkItem {
  id: string;
  title: string;
  description: string;
  ultra5xQuota: string;
  ultra20xQuota: string;
  actionUrl: string;
  actionLabel: string;
  frequency: 'monthly' | 'once';
}

export interface CatalogData {
  schemaVersion: number;
  catalogVersion: string;
  updatedAt: string;
  tools: CatalogTool[];
  feeds: RssFeedSource[];
  monthlyPerks: MonthlyPerkItem[];
}

export interface DetectedAppStatus {
  installed: boolean;
  exePath?: string;
  source?: 'path' | 'start-menu' | 'custom';
}

export interface ChromeProfileInfo {
  directory: string;
  name: string;
  email?: string;
}

export interface ChromeDetectionInfo {
  chromePath?: string;
  edgePath?: string;
  profiles: ChromeProfileInfo[];
}

export interface RadarItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  sourceId: string;
  sourceName: string;
  rawSnippet: string;
  titleZh?: string;
  summaryZh?: string;
  ultraRelevance?: string;
  actionHint?: string;
  tag: NewsTag;
  importance: NewsImportance;
  aiProcessed: boolean;
  isRead: boolean;
}

export interface AppSettings {
  ultraTier: UltraPlanTier;
  theme: 'dark' | 'light';
  fontSize: FontSizePreset;
  chromeProfile: string;
  defaultWebMode: 'chrome-app' | 'browser';
  geminiModel: string;
  radarAutoSyncMinutes: number;
  notifyLevel: 'high' | 'all' | 'off';
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  customCatalogUrl: string;
  globalShortcut: string;
  closeToTray: boolean;
  launchAtStartup: boolean;
  disabledFeedIds: string[];
}

export interface UserToolPreferences {
  favorites: string[];
  hiddenIds: string[];
  launchModeOverrides: Record<string, PreferredLaunchMode>;
  customLocalPaths: Record<string, string>;
  customTools: CatalogTool[];
}

export interface AppUpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  availableVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  progressPercent?: number;
  message?: string;
  isPackaged: boolean;
}

export interface CatalogUpdateResult {
  updated: boolean;
  previousVersion: string;
  currentVersion: string;
  addedTools: string[];
  message: string;
}

export interface BootstrapPayload {
  appVersion: string;
  isPackaged: boolean;
  settings: AppSettings;
  hasApiKey: boolean;
  apiKeyPreview: string;
  catalog: CatalogData;
  preferences: UserToolPreferences;
  detectedApps: Record<string, DetectedAppStatus>;
  chromeInfo: ChromeDetectionInfo;
  radarItems: RadarItem[];
  lastRadarSyncAt: string | null;
  lastCatalogCheckAt: string | null;
  claimedPerks: Record<string, string>;
  newToolIds: string[];
  appUpdate: AppUpdateState;
}

export interface LaunchResult {
  ok: boolean;
  modeUsed?: string;
  target?: string;
  error?: string;
}

export interface RadarRefreshResult {
  ok: boolean;
  totalFetched: number;
  newCount: number;
  aiSummarizedCount: number;
  errors: string[];
  items: RadarItem[];
  lastRadarSyncAt: string;
}

export interface ModelListResult {
  ok: boolean;
  models: { id: string; displayName: string; description?: string }[];
  error?: string;
}
