import type { LicenseState, AppEntry } from '../shared/types';

interface UpdateStatus {
  status: 'checking' | 'downloading' | 'ready' | 'none';
  version?: string;
}

declare global {
  interface Window {
    api: {
      activateKey(key: string): Promise<{ ok: boolean; reason: string }>;
      getKey(): Promise<string | null>;
      clearKey(): Promise<{ ok: boolean }>;
      unbindDevice(clearSessions: boolean): Promise<{ ok: boolean; reason: string }>;
      requestState(): Promise<boolean>;
      onLicenseState(cb: (s: LicenseState) => void): void;
      listApps(): Promise<AppEntry[]>;
      upsertApp(entry: AppEntry): Promise<AppEntry[]>;
      deleteApp(id: string): Promise<AppEntry[]>;
      openTab(app: AppEntry, profileId?: string): Promise<string>;
      focusTab(tabId: string): Promise<void>;
      closeTab(tabId: string): Promise<void>;
      addProfile(appId: string): Promise<string>;
      setLayout(l: { sidebarOpen: boolean; hasTabs: boolean; overlayOpen: boolean }): Promise<void>;
      launchApp(exePath: string): Promise<boolean>;
      onUpdateStatus(cb: (s: UpdateStatus) => void): void;
      requestUpdateStatus(): Promise<UpdateStatus>;
      installUpdate(): Promise<boolean>;
      getProxy(): Promise<string | null>;
      setProxy(url: string | null): Promise<string | null>;
    };
  }
}

export {};
