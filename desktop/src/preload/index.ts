import { contextBridge, ipcRenderer } from 'electron';
import type { LicenseState, AppEntry } from '../shared/types.js';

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
  setBounds: (b: { x: number; y: number; width: number; height: number }): Promise<void> =>
    ipcRenderer.invoke('tabs:setBounds', b),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('tabs:openExternal', url),
  launchApp: (exePath: string): Promise<boolean> => ipcRenderer.invoke('tools:launch', exePath),
});
