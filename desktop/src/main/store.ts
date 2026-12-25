import { app } from 'electron';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { AppEntry } from '../shared/types.js';

interface StoreData {
  licenseKey: string | null;
  apps: AppEntry[];
}

let data: StoreData | null = null;

function file(): string {
  return path.join(app.getPath('userData'), 'tools-manager.json');
}

function load(): StoreData {
  if (data) return data;
  try {
    if (existsSync(file())) {
      data = JSON.parse(readFileSync(file(), 'utf8')) as StoreData;
    }
  } catch {
    data = null;
  }
  if (!data || !Array.isArray(data.apps)) {
    data = { licenseKey: data?.licenseKey ?? null, apps: [] };
  }
  return data;
}

function save(): void {
  writeFileSync(file(), JSON.stringify(data, null, 2));
}

export function getLicenseKey(): string | null {
  return load().licenseKey ?? null;
}

export function setLicenseKey(key: string): void {
  load().licenseKey = key;
  save();
}

export function clearLicenseKey(): void {
  load().licenseKey = null;
  save();
}

export function listApps(): AppEntry[] {
  return load().apps;
}

export function upsertApp(entry: AppEntry): void {
  const d = load();
  const i = d.apps.findIndex((a) => a.id === entry.id);
  if (i >= 0) d.apps[i] = entry;
  else d.apps.push(entry);
  save();
}

export function deleteApp(id: string): void {
  const d = load();
  d.apps = d.apps.filter((a) => a.id !== id);
  save();
}

export function addProfile(appId: string): string {
  const d = load();
  const a = d.apps.find((x) => x.id === appId);
  if (!a) throw new Error('app not found');
  const id = randomUUID();
  a.profiles = a.profiles ?? [];
  a.profiles.push(id);
  save();
  return id;
}
