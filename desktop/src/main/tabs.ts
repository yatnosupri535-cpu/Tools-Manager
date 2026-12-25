import { WebContentsView, BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import type { AppEntry } from '../shared/types.js';
import { addProfile } from './store.js';

interface Tab {
  id: string;
  appId: string;
  profileId: string;
  view: WebContentsView;
}

const tabs = new Map<string, Tab>();
let activeTabId: string | null = null;
let win: BrowserWindow | null = null;
let bounds = { x: 0, y: 0, width: 0, height: 0 };

export function initTabs(w: BrowserWindow): void {
  win = w;
}

export function setContentBounds(b: { x: number; y: number; width: number; height: number }): void {
  bounds = b;
  const t = activeTabId ? tabs.get(activeTabId) : null;
  if (t) t.view.setBounds(bounds);
}

function partitionFor(appId: string, profileId: string): string {
  return `persist:app-${appId}-${profileId}`;
}

export function openWebTab(app: AppEntry, profileId = 'default', url?: string): string {
  if (!win || !app.url) return '';
  const id = randomUUID();

  const view = new WebContentsView({
    webPreferences: {
      partition: partitionFor(app.id, profileId),
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Popup (mis. OAuth login) → buka sebagai tab baru di profil/sesi yang sama.
  view.webContents.setWindowOpenHandler(({ url: popupUrl }) => {
    openWebTab(app, profileId, popupUrl);
    return { action: 'deny' };
  });

  const tab: Tab = { id, appId: app.id, profileId, view };
  tabs.set(id, tab);
  win.contentView.addChildView(view);
  view.webContents.loadURL(url ?? app.url).catch(() => {});

  focusTab(id);
  return id;
}

export function focusTab(tabId: string): void {
  const tab = tabs.get(tabId);
  if (!tab || !win) return;
  activeTabId = tabId;
  for (const t of tabs.values()) {
    if (t.id === tabId) {
      t.view.setVisible(true);
      t.view.setBounds(bounds);
    } else {
      t.view.setVisible(false);
    }
  }
}

export function closeTab(tabId: string): void {
  const tab = tabs.get(tabId);
  if (!tab || !win) return;
  win.contentView.removeChildView(tab.view);
  tab.view.webContents.close();
  tabs.delete(tabId);
  if (activeTabId === tabId) {
    activeTabId = null;
    const next = [...tabs.keys()].pop();
    if (next) focusTab(next);
  }
}

export function addProfileToApp(appId: string): string {
  return addProfile(appId);
}

export function listTabs(): { id: string; appId: string; profileId: string }[] {
  return [...tabs.values()].map(({ id, appId, profileId }) => ({ id, appId, profileId }));
}
