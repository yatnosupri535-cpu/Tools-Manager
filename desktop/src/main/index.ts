import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import path from 'node:path';
import { activate, check, unbind, isValidNow } from './licenseClient.js';
import { PUBLIC_KEYS, CHECK_INTERVAL_MS, OFFLINE_TOLERANCE_MS } from '../shared/config.js';
import { getDeviceId } from './deviceId.js';
import { getLicenseKey, setLicenseKey, clearLicenseKey, listApps, upsertApp, deleteApp } from './store.js';
import { initTabs, openWebTab, focusTab, closeTab, addProfileToApp, setLayout, clearAllSessions, closeAllTabs } from './tabs.js';
import { launchDesktopApp } from './launcher.js';
import { initUpdater } from './updater.js';
import { setProxy, getProxy } from './proxy.js';
import type { LicenseState } from '../shared/types.js';

const REASON: Record<string, string> = {
  expired: 'Lisensi kedaluwarsa.',
  revoked: 'Lisensi dicabut.',
  device_mismatch: 'Lisensi dipakai device lain, atau device di-reset.',
  invalid: 'Lisensi tidak valid.',
};

function monotonicMs(): number {
  return process.uptime() * 1000;
}

let lastOkMonotonic: number | null = null;

function emit(state: LicenseState): void {
  // Keluar dari Workspace (lock/logout/unbind) → tutup semua tab supaya
  // view web native tidak menutupi layar login/lock.
  if (!state.ok) closeAllTabs();
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('license:state', state);
  }
}

async function verifyCurrent(): Promise<void> {
  const key = getLicenseKey();
  if (!key) {
    emit({ ok: false, reason: 'Belum ada lisensi.' });
    return;
  }
  const deviceId = getDeviceId();
  try {
    const s = await check(key, deviceId);
    const now = monotonicMs();
    // Delta 0 → cuma verifikasi signature; jendela offline tidak terpakai untuk cek segar.
    if (s.status === 'ok' && isValidNow(s, PUBLIC_KEYS, now, now)) {
      lastOkMonotonic = now;
      emit({ ok: true, reason: '' });
      return;
    }
    emit({ ok: false, reason: REASON[s.status] ?? 'Respons server tidak valid.' });
  } catch {
    // offline: toleransi dihitung dari cek sukses terakhir (jam monotonic).
    if (lastOkMonotonic !== null && monotonicMs() - lastOkMonotonic <= OFFLINE_TOLERANCE_MS) {
      emit({ ok: true, reason: '' });
    } else {
      emit({ ok: false, reason: 'Tidak ada koneksi. Periksa internet.' });
    }
  }
}

function startLicenseLoop(): void {
  verifyCurrent();
  setInterval(verifyCurrent, CHECK_INTERVAL_MS);
}

function registerIpc(): void {
  ipcMain.handle('license:activate', async (_e, key: string) => {
    try {
      const deviceId = getDeviceId();
      const s = await activate(key, deviceId);
      const now = monotonicMs();
      if (s.status === 'ok' && isValidNow(s, PUBLIC_KEYS, now, now)) {
        setLicenseKey(key);
        lastOkMonotonic = now;
        emit({ ok: true, reason: '' });
        return { ok: true, reason: '' };
      }
      return { ok: false, reason: REASON[s.status] ?? 'Lisensi tidak valid.' };
    } catch {
      return { ok: false, reason: 'Tidak bisa terhubung ke server.' };
    }
  });

  ipcMain.handle('license:getKey', () => getLicenseKey());

  ipcMain.handle('license:clear', () => {
    clearLicenseKey();
    lastOkMonotonic = null;
    emit({ ok: false, reason: 'Belum ada lisensi.' });
    return { ok: true };
  });

  ipcMain.handle('license:unbind', async (_e, clearSessions: boolean) => {
    const key = getLicenseKey();
    if (!key) return { ok: false, reason: 'Belum ada lisensi.' };
    try {
      const deviceId = getDeviceId();
      const s = await unbind(key, deviceId);
      const now = monotonicMs();
      if (s.status === 'ok' && isValidNow(s, PUBLIC_KEYS, now, now)) {
        clearLicenseKey();
        lastOkMonotonic = null;
        if (clearSessions) await clearAllSessions();
        emit({ ok: false, reason: 'Belum ada lisensi.' });
        return { ok: true, reason: '' };
      }
      return { ok: false, reason: REASON[s.status] ?? 'Gagal lepas perangkat.' };
    } catch {
      return { ok: false, reason: 'Tidak bisa terhubung ke server.' };
    }
  });

  ipcMain.handle('license:requestState', async () => {
    await verifyCurrent();
    return true;
  });

  ipcMain.handle('tools:list', () => listApps());
  ipcMain.handle('tools:upsert', (_e, entry) => {
    upsertApp(entry);
    return listApps();
  });
  ipcMain.handle('tools:delete', (_e, id: string) => {
    deleteApp(id);
    return listApps();
  });

  ipcMain.handle('tabs:open', (_e, app, profileId: string) => openWebTab(app, profileId));
  ipcMain.handle('tabs:focus', (_e, tabId: string) => focusTab(tabId));
  ipcMain.handle('tabs:close', (_e, tabId: string) => closeTab(tabId));
  ipcMain.handle('tabs:addProfile', (_e, appId: string) => addProfileToApp(appId));
  ipcMain.handle('tabs:setLayout', (_e, l) => setLayout(l));
  ipcMain.handle('tools:launch', (_e, exePath: string) => {
    launchDesktopApp(exePath);
    return true;
  });

  ipcMain.handle('proxy:get', () => getProxy());
  ipcMain.handle('proxy:set', async (_e, url: string | null) => {
    await setProxy(url);
    return getProxy();
  });
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  initTabs(win);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();
  startLicenseLoop();
  initUpdater();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
