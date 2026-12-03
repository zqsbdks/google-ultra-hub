import { contextBridge, ipcRenderer } from 'electron';
import type { UltraHubApi } from '../src/global';
import type { AppUpdateState, RadarItem } from '../src/shared/types';

const api: UltraHubApi = {
  bootstrap: () => ipcRenderer.invoke('hub:bootstrap'),
  updateSettings: (patch) => ipcRenderer.invoke('hub:update-settings', patch),
  setApiKey: (apiKey) => ipcRenderer.invoke('hub:set-api-key', apiKey),
  testGeminiModels: (apiKey) => ipcRenderer.invoke('hub:test-gemini-models', apiKey),
  scanLocalApps: () => ipcRenderer.invoke('hub:scan-local-apps'),
  launchTool: (toolId, overrideMode) => ipcRenderer.invoke('hub:launch-tool', toolId, overrideMode),
  openExternalUrl: (url, useChromeApp) => ipcRenderer.invoke('hub:open-external-url', url, useChromeApp),
  pickLocalExecutable: () => ipcRenderer.invoke('hub:pick-local-executable'),
  toggleFavorite: (toolId) => ipcRenderer.invoke('hub:toggle-favorite', toolId),
  toggleHidden: (toolId) => ipcRenderer.invoke('hub:toggle-hidden', toolId),
  setToolLaunchMode: (toolId, mode) => ipcRenderer.invoke('hub:set-tool-launch-mode', toolId, mode),
  setToolLocalPath: (toolId, exePath) => ipcRenderer.invoke('hub:set-tool-local-path', toolId, exePath),
  upsertCustomTool: (tool) => ipcRenderer.invoke('hub:upsert-custom-tool', tool),
  deleteCustomTool: (toolId) => ipcRenderer.invoke('hub:delete-custom-tool', toolId),
  clearNewToolBadge: (toolId) => ipcRenderer.invoke('hub:clear-new-tool-badge', toolId),
  refreshRadar: (options) => ipcRenderer.invoke('hub:refresh-radar', options),
  summarizeUnreadRadar: () => ipcRenderer.invoke('hub:summarize-unread-radar'),
  summarizeSingleRadarItem: (itemId) => ipcRenderer.invoke('hub:summarize-radar-item', itemId),
  markRadarRead: (itemId) => ipcRenderer.invoke('hub:mark-radar-read', itemId),
  togglePerkClaimed: (perkId, periodKey) => ipcRenderer.invoke('hub:toggle-perk-claimed', perkId, periodKey),
  checkCatalogUpdate: () => ipcRenderer.invoke('hub:check-catalog-update'),
  checkAppUpdate: () => ipcRenderer.invoke('hub:check-app-update'),
  downloadAppUpdate: () => ipcRenderer.invoke('hub:download-app-update'),
  installAppUpdate: () => ipcRenderer.invoke('hub:install-app-update'),
  onNavigateTab: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, tab: 'tools' | 'radar' | 'perks' | 'settings') => cb(tab);
    ipcRenderer.on('hub:navigate-tab', listener);
    return () => ipcRenderer.removeListener('hub:navigate-tab', listener);
  },
  onAppUpdateState: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, state: AppUpdateState) => cb(state);
    ipcRenderer.on('hub:app-update-state', listener);
    return () => ipcRenderer.removeListener('hub:app-update-state', listener);
  },
  onRadarUpdated: (cb) => {
    const listener = (
      _: Electron.IpcRendererEvent,
      payload: { items: RadarItem[]; lastRadarSyncAt: string | null }
    ) => cb(payload);
    ipcRenderer.on('hub:radar-updated', listener);
    return () => ipcRenderer.removeListener('hub:radar-updated', listener);
  }
};

contextBridge.exposeInMainWorld('ultraHub', api);
