import { contextBridge, ipcRenderer } from 'electron';
import type { LicenseState } from '../shared/types.js';

contextBridge.exposeInMainWorld('api', {
  activateKey: (key: string): Promise<{ ok: boolean; reason: string }> =>
    ipcRenderer.invoke('license:activate', key),
  getKey: (): Promise<string | null> => ipcRenderer.invoke('license:getKey'),
  clearKey: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('license:clear'),
  requestState: (): Promise<boolean> => ipcRenderer.invoke('license:requestState'),
  onLicenseState: (cb: (s: LicenseState) => void): void => {
    ipcRenderer.on('license:state', (_e, s: LicenseState) => cb(s));
  },
});
