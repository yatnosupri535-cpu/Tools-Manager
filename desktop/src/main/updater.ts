import { autoUpdater } from 'electron-updater';
import { BrowserWindow, ipcMain } from 'electron';

const UPDATE_CHECK_MS = 30 * 60 * 1000;

export interface UpdateStatus {
  status: 'checking' | 'downloading' | 'ready' | 'none';
  version?: string;
}

function send(s: UpdateStatus): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('update:status', s);
  }
}

export function initUpdater(): void {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    send({ status: 'downloading', version: info.version });
  });

  autoUpdater.on('update-downloaded', (info) => {
    send({ status: 'ready', version: info.version });
  });

  autoUpdater.on('error', () => {
    // diam saja — jangan ganggu member kalau cek update gagal (offline dll)
  });

  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall();
    return true;
  });

  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), UPDATE_CHECK_MS);
}
