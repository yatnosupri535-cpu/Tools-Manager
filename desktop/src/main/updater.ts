import { autoUpdater } from 'electron-updater';
import { BrowserWindow, ipcMain, app } from 'electron';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

const UPDATE_CHECK_MS = 30 * 60 * 1000;

export interface UpdateStatus {
  status: 'checking' | 'downloading' | 'ready' | 'error' | 'none';
  version?: string;
  message?: string;
}

let lastStatus: UpdateStatus = { status: 'none' };

function log(msg: string): void {
  try {
    appendFileSync(
      join(app.getPath('userData'), 'updater.log'),
      `${new Date().toISOString()} ${msg}\n`,
    );
  } catch {
    /* abaikan */
  }
}

function send(s: UpdateStatus): void {
  lastStatus = s;
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('update:status', s);
  }
}

export function initUpdater(): void {
  autoUpdater.logger = { info: log, warn: log, error: log, debug: log };
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    log(`update-available ${info.version}`);
    send({ status: 'downloading', version: info.version });
  });

  autoUpdater.on('update-downloaded', (info) => {
    log(`update-downloaded ${info.version}`);
    send({ status: 'ready', version: info.version });
  });

  autoUpdater.on('error', (err) => {
    const msg = err && (err as Error).message ? (err as Error).message : String(err);
    log(`error ${msg}`);
    send({ status: 'error', message: msg });
  });

  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall();
    return true;
  });

  // Renderer minta status terbaru saat mount — supaya tidak kelewat kalau
  // cek selesai sebelum renderer sempat subscribe (race condition).
  ipcMain.handle('update:requestStatus', () => lastStatus);

  function doCheck(): void {
    log('checkForUpdates start');
    autoUpdater
      .checkForUpdates()
      .then((r) => {
        log(`check result: ${r ? `update ${r.updateInfo.version}` : 'no update'}`);
      })
      .catch((e) => {
        log(`check error ${(e as Error).message}`);
      });
  }

  doCheck();
  setInterval(doCheck, UPDATE_CHECK_MS);
}
