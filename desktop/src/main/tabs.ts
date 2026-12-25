import { WebContentsView, BrowserWindow, session, app } from 'electron';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AppEntry } from '../shared/types.js';
import { addProfile, listApps } from './store.js';
import { applyProxyToSession } from './proxy.js';

const SLEEP_AFTER_MS = 10 * 60 * 1000;
const SLEEP_CHECK_MS = 60 * 1000;

interface Tab {
  id: string;
  app: AppEntry;
  profileId: string;
  url: string;
  view: WebContentsView | null; // null = tidur
  lastActiveAt: number;
}

const tabs = new Map<string, Tab>();
let activeTabId: string | null = null;
let win: BrowserWindow | null = null;

// Ukuran layout ditentukan PASTI di sini (bukan diukur dari DOM, yang tidak
// reliable di WebContentsView). Nilai ini harus sama dengan CSS renderer.
const SIDEBAR_WIDTH = 260;
const HEADER_HEIGHT = 0; // header atas dihapus — tombol pindah ke sidebar, view web full ke atas
const TABBAR_HEIGHT = 40;

let layout = { sidebarOpen: true, hasTabs: false, overlayOpen: false };

export function initTabs(w: BrowserWindow): void {
  win = w;
  w.on('resize', applyBounds);
  setInterval(sleepIdleTabs, SLEEP_CHECK_MS);
}

// Atur visibilitas + posisi semua view web. Saat ada dialog/overlay DOM di
// tengah layar, view web WAJIB disembunyikan — view native selalu di atas DOM,
// jadi kalau tidak disembunyikan, dialog React ketutup.
function applyBounds(): void {
  if (!win) return;
  const [cw, ch] = win.getContentSize();
  const x = layout.sidebarOpen ? SIDEBAR_WIDTH : 0;
  const y = HEADER_HEIGHT + (layout.hasTabs ? TABBAR_HEIGHT : 0);
  const rect = { x, y, width: Math.max(0, cw - x), height: Math.max(0, ch - y) };
  for (const t of tabs.values()) {
    if (!t.view) continue;
    if (t.id !== activeTabId) {
      t.view.setVisible(false);
      continue;
    }
    if (layout.overlayOpen) {
      t.view.setVisible(false);
    } else {
      t.view.setVisible(true);
      t.view.setBounds(rect);
    }
  }
}

export function setLayout(l: { sidebarOpen: boolean; hasTabs: boolean; overlayOpen: boolean }): void {
  layout = l;
  applyBounds();
}

function partitionFor(appId: string, profileId: string): string {
  return `persist:app-${appId}-${profileId}`;
}

function createView(app: AppEntry, profileId: string): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      partition: partitionFor(app.id, profileId),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // Popup (mis. OAuth login) → buka sebagai tab baru di profil/sesi yang sama.
  view.webContents.setWindowOpenHandler(({ url }) => {
    openWebTab(app, profileId, url);
    return { action: 'deny' };
  });
  // Download: tampilkan dialog simpan dengan default folder Downloads.
  view.webContents.session.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({
      defaultPath: join(app.getPath('downloads'), item.getFilename()),
    });
  });
  // Terapkan proxy yang sedang aktif (kalau ada) ke tab baru.
  applyProxyToSession(view.webContents.session).catch(() => {});
  return view;
}

export function openWebTab(app: AppEntry, profileId = 'default', url?: string): string {
  if (!win || !app.url) return '';
  const id = randomUUID();
  const tab: Tab = {
    id,
    app,
    profileId,
    url: url ?? app.url,
    view: null,
    lastActiveAt: Date.now(),
  };
  tabs.set(id, tab);
  wakeTab(id);
  focusTab(id);
  return id;
}

export function focusTab(tabId: string): void {
  let tab = tabs.get(tabId);
  if (!tab || !win) return;
  if (!tab.view) wakeTab(tabId);
  tab = tabs.get(tabId)!;
  activeTabId = tabId;
  tab.lastActiveAt = Date.now();
  applyBounds();
}

export function closeTab(tabId: string): void {
  const tab = tabs.get(tabId);
  if (!tab || !win) return;
  if (tab.view) {
    win.contentView.removeChildView(tab.view);
    tab.view.webContents.close();
  }
  tabs.delete(tabId);
  if (activeTabId === tabId) {
    activeTabId = null;
    const next = [...tabs.keys()].pop();
    if (next) focusTab(next);
  }
}

export function sleepTab(tabId: string): void {
  const t = tabs.get(tabId);
  if (!t || !t.view || !win) return;
  const current = t.view.webContents.getURL();
  if (current) t.url = current;
  win.contentView.removeChildView(t.view);
  t.view.webContents.close();
  t.view = null;
}

export function wakeTab(tabId: string): void {
  const t = tabs.get(tabId);
  if (!t || t.view || !win) return;
  t.view = createView(t.app, t.profileId);
  win.contentView.addChildView(t.view);
  t.view.webContents.loadURL(t.url).catch(() => {});
}

function sleepIdleTabs(): void {
  const now = Date.now();
  for (const t of tabs.values()) {
    if (t.id !== activeTabId && t.view && now - t.lastActiveAt > SLEEP_AFTER_MS) {
      sleepTab(t.id);
    }
  }
}

export function addProfileToApp(appId: string): string {
  return addProfile(appId);
}

export function closeAllTabs(): void {
  for (const id of [...tabs.keys()]) {
    closeTab(id);
  }
}

// Hapus semua sesi login (cookies/storage) dari seluruh partition profil web app.
export async function clearAllSessions(): Promise<void> {
  for (const appEntry of listApps()) {
    const profiles = ['default', ...(appEntry.profiles ?? [])];
    for (const p of profiles) {
      await session.fromPartition(partitionFor(appEntry.id, p)).clearStorageData();
    }
  }
}
