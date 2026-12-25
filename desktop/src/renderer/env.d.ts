import type { LicenseState, AppEntry } from '../shared/types';

declare global {
  interface Window {
    api: {
      activateKey(key: string): Promise<{ ok: boolean; reason: string }>;
      getKey(): Promise<string | null>;
      clearKey(): Promise<{ ok: boolean }>;
      requestState(): Promise<boolean>;
      onLicenseState(cb: (s: LicenseState) => void): void;
      listApps(): Promise<AppEntry[]>;
      upsertApp(entry: AppEntry): Promise<AppEntry[]>;
      deleteApp(id: string): Promise<AppEntry[]>;
    };
  }
}

export {};
