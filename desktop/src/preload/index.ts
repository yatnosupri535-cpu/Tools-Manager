import { contextBridge, ipcRenderer } from 'electron';
import type { LicenseState, AppEntry } from '../shared/types.js';

interface UpdateStatus {
  status: 'checking' | 'downloading' | 'ready' | 'none';
  version?: string;
}

contextBridge.exposeInMainWorld('api', {
  activateKey: (key: string): Promise<{ ok: boolean; reason: string }> =>
    ipcRenderer.invoke('license:activate', key),
  getKey: (): Promise<string | null> => ipcRenderer.invoke('license:getKey'),
  clearKey: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('license:clear'),
  unbindDevice: (clearSessions: boolean): Promise<{ ok: boolean; reason: string }> =>
    ipcRenderer.invoke('license:unbind', clearSessions),
  requestState: (): Promise<boolean> => ipcRenderer.invoke('license:requestState'),
  onLicenseState: (cb: (s: LicenseState) => void): void => {
    ipcRenderer.on('license:state', (_e, s: LicenseState) => cb(s));
  },
  listApps: (): Promise<AppEntry[]> => ipcRenderer.invoke('tools:list'),
  upsertApp: (entry: AppEntry): Promise<AppEntry[]> => ipcRenderer.invoke('tools:upsert', entry),
  deleteApp: (id: string): Promise<AppEntry[]> => ipcRenderer.invoke('tools:delete', id),
  openTab: (app: AppEntry, profileId?: string): Promise<string> =>
    ipcRenderer.invoke('tabs:open', app, profileId),
  focusTab: (tabId: string): Promise<void> => ipcRenderer.invoke('tabs:focus', tabId),
  closeTab: (tabId: string): Promise<void> => ipcRenderer.invoke('tabs:close', tabId),
  addProfile: (appId: string): Promise<string> => ipcRenderer.invoke('tabs:addProfile', appId),
  setLayout: (l: { sidebarOpen: boolean; hasTabs: boolean; overlayOpen: boolean }): Promise<void> =>
    ipcRenderer.invoke('tabs:setLayout', l),
  launchApp: (exePath: string): Promise<boolean> => ipcRenderer.invoke('tools:launch', exePath),
  onUpdateStatus: (cb: (s: UpdateStatus) => void): void => {
    ipcRenderer.on('update:status', (_e, s: UpdateStatus) => cb(s));
  },
  requestUpdateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('update:requestStatus'),
  installUpdate: (): Promise<boolean> => ipcRenderer.invoke('update:install'),
  getProxy: (): Promise<string | null> => ipcRenderer.invoke('proxy:get'),
  setProxy: (url: string | null): Promise<string | null> => ipcRenderer.invoke('proxy:set', url),
});
