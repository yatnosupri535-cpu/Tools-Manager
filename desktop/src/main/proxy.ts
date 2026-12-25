import { session, type Session } from 'electron';
import { listApps } from './store.js';

let currentProxyUrl: string | null = null;

function partitionFor(appId: string, profileId: string): string {
  return `persist:app-${appId}-${profileId}`;
}

export function getProxy(): string | null {
  return currentProxyUrl;
}

// Terapkan proxy saat ini ke satu session (dipanggil juga saat tab baru dibuat).
export async function applyProxyToSession(s: Session): Promise<void> {
  await s.setProxy({ proxyRules: currentProxyUrl ?? '' });
}

async function applyToAll(): Promise<void> {
  await applyProxyToSession(session.defaultSession);
  for (const appEntry of listApps()) {
    const profiles = ['default', ...(appEntry.profiles ?? [])];
    for (const p of profiles) {
      await applyProxyToSession(session.fromPartition(partitionFor(appEntry.id, p)));
    }
  }
}

// url: 'host:port' | 'http://host:port' | 'socks5://host:port'. null = matikan.
export async function setProxy(url: string | null): Promise<void> {
  currentProxyUrl = url && url.trim() !== '' ? url.trim() : null;
  await applyToAll();
}
