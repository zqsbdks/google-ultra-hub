import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  Notification,
  Tray
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  BootstrapPayload,
  CatalogTool,
  ChromeDetectionInfo,
  DetectedAppStatus,
  PreferredLaunchMode,
  RadarItem,
  RadarRefreshResult
} from '../src/shared/types';
import {
  detectChromeAndProfiles,
  launchTool,
  resolveEffectiveLaunchMode,
  scanLocalApps
} from './services/localScanner';
import {
  fetchAllFeeds,
  listGeminiModels,
  summarizeItemsWithGemini,
  type GeminiBatchSummaryItem
} from './services/radarService';
import { StateStore } from './services/store';
import {
  AppUpdaterController,
  checkCatalogUpdate
} from './services/updaterService';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let store: StateStore;
let updaterController: AppUpdaterController;
let cachedDetectedApps: Record<string, DetectedAppStatus> = {};
let cachedChromeInfo: ChromeDetectionInfo = { profiles: [{ directory: 'Default', name: 'Default' }] };
let radarTimer: NodeJS.Timeout | null = null;
let catalogTimer: NodeJS.Timeout | null = null;

function resolveAssetPath(fileName: string): string {
  const candidates = [
    path.join(app.getAppPath(), 'assets', fileName),
    path.join(process.cwd(), 'assets', fileName)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function showAndFocusWindow(tab?: 'tools' | 'radar' | 'perks' | 'settings'): void {
  if (!mainWindow) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  if (tab) {
    mainWindow.webContents.send('hub:navigate-tab', tab);
  }
}

function sendDesktopNotification(
  title: string,
  body: string,
  tabOnClick: 'tools' | 'radar' | 'perks' | 'settings'
): void {
  if (!Notification.isSupported()) return;
  const note = new Notification({
    title,
    body,
    icon: resolveAssetPath('icon.png')
  });
  note.on('click', () => {
    showAndFocusWindow(tabOnClick);
  });
  note.show();
}

function refreshLocalEnvironment(): {
  detectedApps: Record<string, DetectedAppStatus>;
  chromeInfo: ChromeDetectionInfo;
} {
  cachedChromeInfo = detectChromeAndProfiles();
  cachedDetectedApps = scanLocalApps(
    store.getAllTools(),
    store.getState().preferences.customLocalPaths
  );
  return { detectedApps: cachedDetectedApps, chromeInfo: cachedChromeInfo };
}

function registerShortcut(accelerator: string): void {
  globalShortcut.unregisterAll();
  const clean = accelerator.trim();
  if (!clean) return;
  try {
    globalShortcut.register(clean, () => {
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        showAndFocusWindow();
      }
    });
  } catch {
    // Ignore invalid shortcut string
  }
}

function applyStartupSetting(enabled: boolean): void {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
  } catch {
    // Ignore OS permission errors
  }
}

function createTray(): void {
  if (tray) return;
  const iconPath = resolveAssetPath('tray-icon.png');
  tray = new Tray(iconPath);
  tray.setToolTip('Google Ultra Hub · 谷歌全家桶中控台');

  const menu = Menu.buildFromTemplate([
    {
      label: '打开 Google Ultra 中控台',
      click: () => showAndFocusWindow('tools')
    },
    {
      label: '查看谷歌新动态雷达',
      click: () => showAndFocusWindow('radar')
    },
    {
      label: '立即刷新新动态',
      click: () => {
        void runRadarSync({ summarize: true, notify: true });
      }
    },
    { type: 'separator' },
    {
      label: '退出程序',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
  tray.on('double-click', () => showAndFocusWindow());
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 940,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b0f19',
    icon: resolveAssetPath('icon.png'),
    autoHideMenuBar: true,
    title: 'Google Ultra Hub · 谷歌全家桶桌面中控台',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && store.getState().settings.closeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }
}

async function runRadarSync(options: {
  summarize?: boolean;
  notify?: boolean;
}): Promise<RadarRefreshResult> {
  const state = store.getState();
  const catalog = store.getCatalog();
  const disabledSet = new Set(state.settings.disabledFeedIds);
  const activeFeeds = catalog.feeds.map((f) => ({
    ...f,
    enabled: !disabledSet.has(f.id)
  }));

  const { items: fetchedItems, errors } = await fetchAllFeeds(activeFeeds);

  const existingById = new Map(state.radarItems.map((item) => [item.id, item]));
  const newlyDiscovered: RadarItem[] = [];

  const merged: RadarItem[] = fetchedItems.map((fresh) => {
    const prev = existingById.get(fresh.id);
    if (prev) {
      return {
        ...fresh,
        titleZh: prev.titleZh,
        summaryZh: prev.summaryZh,
        ultraRelevance: prev.ultraRelevance,
        actionHint: prev.actionHint,
        tag: prev.aiProcessed ? prev.tag : fresh.tag,
        importance: prev.aiProcessed ? prev.importance : fresh.importance,
        aiProcessed: prev.aiProcessed,
        isRead: prev.isRead
      };
    }
    newlyDiscovered.push(fresh);
    return fresh;
  });

  let aiSummarizedCount = 0;
  const apiKey = store.getApiKey();
  const shouldSummarize = options.summarize !== false && Boolean(apiKey);

  if (shouldSummarize) {
    const unsummarized = merged.filter((m) => !m.aiProcessed).slice(0, 12);
    if (unsummarized.length > 0) {
      const { updatedItems, error } = await summarizeItemsWithGemini(
        unsummarized,
        apiKey,
        state.settings.geminiModel
      );
      if (error) {
        errors.push(error);
      }
      for (const item of merged) {
        const ai = updatedItems.get(item.id);
        if (ai) {
          item.titleZh = ai.titleZh;
          item.summaryZh = ai.summaryZh;
          item.ultraRelevance = ai.ultraRelevance;
          item.actionHint = ai.actionHint;
          item.tag = ai.tag;
          item.importance = ai.importance;
          item.aiProcessed = true;
          aiSummarizedCount++;
        }
      }
    }
  }

  const nowIso = new Date().toISOString();
  state.radarItems = merged;
  state.lastRadarSyncAt = nowIso;
  store.save();

  mainWindow?.webContents.send('hub:radar-updated', {
    items: merged,
    lastRadarSyncAt: nowIso
  });

  if (options.notify && newlyDiscovered.length > 0 && state.settings.notifyLevel !== 'off') {
    const freshAfterMerge = merged.filter((m) => newlyDiscovered.some((n) => n.id === m.id));
    const alertItems =
      state.settings.notifyLevel === 'high'
        ? freshAfterMerge.filter((m) => m.importance === 'high')
        : freshAfterMerge;

    if (alertItems.length > 0) {
      const top = alertItems[0];
      sendDesktopNotification(
        `谷歌新动态 (${alertItems.length} 条重要更新)`,
        top.titleZh || top.title,
        'radar'
      );
    }
  }

  return {
    ok: true,
    totalFetched: merged.length,
    newCount: newlyDiscovered.length,
    aiSummarizedCount,
    errors,
    items: merged,
    lastRadarSyncAt: nowIso
  };
}

function checkMonthlyPerkReminder(): void {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const state = store.getState();
  if (state.lastMonthlyReminderMonth === monthKey) {
    return;
  }
  const catalog = store.getCatalog();
  const unclaimedMonthly = catalog.monthlyPerks.filter(
    (p) => p.frequency === 'monthly' && state.claimedPerks[p.id] !== monthKey
  );
  if (unclaimedMonthly.length > 0) {
    state.lastMonthlyReminderMonth = monthKey;
    store.save();
    sendDesktopNotification(
      `Ultra 本月福利待核对 (${monthKey})`,
      `本月有 ${unclaimedMonthly.length} 项月度额度（含 API 抵扣金与 Flow 积分）待确认领取。`,
      'perks'
    );
  }
}

function resetBackgroundTimers(): void {
  if (radarTimer) clearInterval(radarTimer);
  if (catalogTimer) clearInterval(catalogTimer);

  const minutes = Math.max(15, store.getState().settings.radarAutoSyncMinutes || 60);
  radarTimer = setInterval(() => {
    void runRadarSync({ summarize: true, notify: true });
  }, minutes * 60 * 1000);

  catalogTimer = setInterval(() => {
    void runCatalogSync(true);
  }, 6 * 60 * 60 * 1000);
}

async function runCatalogSync(notifyOnUpdate: boolean) {
  const state = store.getState();
  const currentCatalog = store.getCatalog();
  const { result, mergedCatalog, addedIds } = await checkCatalogUpdate(
    currentCatalog,
    state.settings
  );

  const nowIso = new Date().toISOString();
  state.lastCatalogCheckAt = nowIso;

  if (mergedCatalog) {
    state.cachedCatalog = mergedCatalog;
    const newSet = new Set([...state.newToolIds, ...addedIds]);
    state.newToolIds = [...newSet];
    store.save();
    refreshLocalEnvironment();

    if (notifyOnUpdate && addedIds.length > 0) {
      sendDesktopNotification(
        '发现 Google 新工具已自动上线',
        `工作台已热更新清单 (${result.currentVersion})，新增：${result.addedTools.join('、')}`,
        'tools'
      );
    }
  } else {
    store.save();
  }

  return {
    result,
    catalog: mergedCatalog,
    newToolIds: state.newToolIds,
    detectedApps: cachedDetectedApps,
    lastCatalogCheckAt: nowIso
  };
}

function setupIpc(): void {
  ipcMain.handle('hub:bootstrap', async (): Promise<BootstrapPayload> => {
    const state = store.getState();
    const { detectedApps, chromeInfo } = refreshLocalEnvironment();
    return {
      appVersion: app.getVersion(),
      isPackaged: app.isPackaged,
      settings: state.settings,
      hasApiKey: Boolean(store.getApiKey()),
      apiKeyPreview: store.getApiKeyPreview(),
      catalog: store.getCatalog(),
      preferences: state.preferences,
      detectedApps,
      chromeInfo,
      radarItems: state.radarItems,
      lastRadarSyncAt: state.lastRadarSyncAt,
      lastCatalogCheckAt: state.lastCatalogCheckAt,
      claimedPerks: state.claimedPerks,
      newToolIds: state.newToolIds,
      appUpdate: updaterController.getState()
    };
  });

  ipcMain.handle('hub:update-settings', async (_, patch: Partial<AppSettings>) => {
    const updated = store.updateSettings(patch);
    if (patch.globalShortcut !== undefined) {
      registerShortcut(updated.globalShortcut);
    }
    if (patch.launchAtStartup !== undefined) {
      applyStartupSetting(updated.launchAtStartup);
    }
    if (patch.radarAutoSyncMinutes !== undefined) {
      resetBackgroundTimers();
    }
    return updated;
  });

  ipcMain.handle('hub:set-api-key', async (_, apiKey: string) => {
    store.setApiKey(apiKey);
    return {
      hasApiKey: Boolean(store.getApiKey()),
      apiKeyPreview: store.getApiKeyPreview()
    };
  });

  ipcMain.handle('hub:test-gemini-models', async (_, customKey?: string) => {
    const keyToUse = customKey?.trim() || store.getApiKey();
    return listGeminiModels(keyToUse);
  });

  ipcMain.handle('hub:scan-local-apps', async () => {
    return refreshLocalEnvironment();
  });

  ipcMain.handle(
    'hub:launch-tool',
    async (_, toolId: string, overrideMode?: 'local' | 'chrome-app' | 'browser') => {
      const tool = store.getAllTools().find((t) => t.id === toolId);
      if (!tool) {
        return { ok: false, error: '找不到该工具配置。' };
      }
      const state = store.getState();
      const detected = cachedDetectedApps[tool.id];
      const effectiveMode =
        overrideMode ??
        resolveEffectiveLaunchMode(tool, state.preferences, state.settings, detected);
      return launchTool(tool, effectiveMode, state.settings, cachedChromeInfo, detected);
    }
  );

  ipcMain.handle('hub:open-external-url', async (_, url: string, useChromeApp = false) => {
    const state = store.getState();
    const dummyTool: CatalogTool = {
      id: 'external-link',
      name: 'External',
      subtitle: '',
      category: 'ai',
      launchKind: 'web',
      url,
      tier: 'free',
      icon: 'Globe',
      accentColor: '#4285F4'
    };
    return launchTool(
      dummyTool,
      useChromeApp ? state.settings.defaultWebMode : 'browser',
      state.settings,
      cachedChromeInfo
    );
  });

  ipcMain.handle('hub:pick-local-executable', async () => {
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: '选择本地应用程序或快捷方式',
      properties: ['openFile'],
      filters: [
        { name: 'Windows 程序或快捷方式', extensions: ['exe', 'lnk', 'bat', 'cmd'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('hub:toggle-favorite', async (_, toolId: string) => {
    return store.toggleFavorite(toolId);
  });

  ipcMain.handle('hub:toggle-hidden', async (_, toolId: string) => {
    return store.toggleHidden(toolId);
  });

  ipcMain.handle(
    'hub:set-tool-launch-mode',
    async (_, toolId: string, mode: PreferredLaunchMode) => {
      return store.setToolLaunchMode(toolId, mode);
    }
  );

  ipcMain.handle('hub:set-tool-local-path', async (_, toolId: string, exePath: string) => {
    const preferences = store.setToolLocalPath(toolId, exePath);
    const { detectedApps } = refreshLocalEnvironment();
    return { preferences, detectedApps };
  });

  ipcMain.handle('hub:upsert-custom-tool', async (_, tool: CatalogTool) => {
    const preferences = store.upsertCustomTool(tool);
    const { detectedApps } = refreshLocalEnvironment();
    return { preferences, detectedApps };
  });

  ipcMain.handle('hub:delete-custom-tool', async (_, toolId: string) => {
    const preferences = store.deleteCustomTool(toolId);
    refreshLocalEnvironment();
    return preferences;
  });

  ipcMain.handle('hub:clear-new-tool-badge', async (_, toolId?: string) => {
    return store.clearNewToolBadge(toolId);
  });

  ipcMain.handle(
    'hub:refresh-radar',
    async (_, options?: { summarize?: boolean }) => {
      return runRadarSync({
        summarize: options?.summarize ?? true,
        notify: false
      });
    }
  );

  const applySummariesToState = (entries: GeminiBatchSummaryItem[]): number => {
    const state = store.getState();
    let applied = 0;
    const byId = new Map(entries.map((e) => [e.id, e]));
    for (const item of state.radarItems) {
      const ai = byId.get(item.id);
      if (ai) {
        item.titleZh = ai.titleZh;
        item.summaryZh = ai.summaryZh;
        item.ultraRelevance = ai.ultraRelevance;
        item.actionHint = ai.actionHint;
        item.tag = ai.tag;
        item.importance = ai.importance;
        item.aiProcessed = true;
        applied++;
      }
    }
    if (applied > 0) {
      store.save();
      mainWindow?.webContents.send('hub:radar-updated', {
        items: state.radarItems,
        lastRadarSyncAt: state.lastRadarSyncAt
      });
    }
    return applied;
  };

  ipcMain.handle('hub:summarize-unread-radar', async () => {
    const state = store.getState();
    const apiKey = store.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        summarized: 0,
        items: state.radarItems,
        error: '尚未填写 Gemini API Key，请前往「设置与自动更新」配置。'
      };
    }
    const targets = state.radarItems.filter((item) => !item.aiProcessed).slice(0, 6);
    if (targets.length === 0) {
      return { ok: true, summarized: 0, items: state.radarItems };
    }
    let summarized = 0;
    const { error, usedModel, switchedFromModel } = await summarizeItemsWithGemini(
      targets,
      apiKey,
      state.settings.geminiModel,
      (entries) => {
        summarized += applySummariesToState(entries);
      }
    );

    return {
      ok: summarized > 0,
      summarized,
      items: state.radarItems,
      usedModel,
      switchedFromModel,
      warning: summarized > 0 ? error : undefined,
      error:
        summarized === 0
          ? error || '模型未返回有效摘要，请检查所选模型或 API Key 配额。'
          : undefined
    };
  });

  ipcMain.handle('hub:summarize-radar-item', async (_, itemId: string) => {
    const state = store.getState();
    const apiKey = store.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        items: state.radarItems,
        error: '尚未填写 Gemini API Key，请前往「设置与自动更新」配置。'
      };
    }
    const target = state.radarItems.find((item) => item.id === itemId);
    if (!target) {
      return { ok: false, items: state.radarItems, error: '找不到该动态条目。' };
    }
    let applied = 0;
    const { error, usedModel, switchedFromModel } = await summarizeItemsWithGemini(
      [target],
      apiKey,
      state.settings.geminiModel,
      (entries) => {
        applied += applySummariesToState(entries);
      }
    );
    if (applied > 0) {
      return { ok: true, items: state.radarItems, usedModel, switchedFromModel };
    }
    return {
      ok: false,
      items: state.radarItems,
      error: error || '单条总结未返回有效结果，请检查模型或 API 额度。'
    };
  });

  ipcMain.handle('hub:mark-radar-read', async (_, itemId?: string) => {
    const state = store.getState();
    for (const item of state.radarItems) {
      if (!itemId || item.id === itemId) {
        item.isRead = true;
      }
    }
    store.save();
    return state.radarItems;
  });

  ipcMain.handle('hub:toggle-perk-claimed', async (_, perkId: string, periodKey: string) => {
    return store.togglePerkClaimed(perkId, periodKey);
  });

  ipcMain.handle('hub:check-catalog-update', async () => {
    return runCatalogSync(false);
  });

  ipcMain.handle('hub:check-app-update', async () => {
    return updaterController.checkForUpdates(store.getState().settings);
  });

  ipcMain.handle('hub:download-app-update', async () => {
    return updaterController.downloadUpdate();
  });

  ipcMain.handle('hub:install-app-update', async () => {
    isQuitting = true;
    updaterController.installAndRestart();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusWindow();
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.googleultrahub.desktop');
    }

    store = new StateStore();
    updaterController = new AppUpdaterController((updateState) => {
      mainWindow?.webContents.send('hub:app-update-state', updateState);
    });

    setupIpc();
    createTray();
    createMainWindow();
    registerShortcut(store.getState().settings.globalShortcut);
    resetBackgroundTimers();

    // Background warm-up checks (non-blocking)
    setTimeout(() => {
      checkMonthlyPerkReminder();
      if (store.getState().radarItems.length === 0) {
        void runRadarSync({ summarize: Boolean(store.getApiKey()), notify: false });
      }
      if (store.getState().settings.githubOwner && store.getState().settings.githubRepo) {
        void runCatalogSync(true);
      }
    }, 3000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !store?.getState().settings.closeToTray) {
      app.quit();
    }
  });
}
