import { verify } from 'node:crypto';
import { SERVER_URL, OFFLINE_TOLERANCE_MS } from '../shared/config.js';
import type { SignedStatus } from '../shared/types.js';

export async function activate(key: string, deviceId: string): Promise<SignedStatus> {
  return post('/api/activate', { licenseKey: key, deviceHash: deviceId });
}

export async function check(key: string, deviceId: string): Promise<SignedStatus> {
  return post('/api/check', { licenseKey: key, deviceHash: deviceId });
}

export async function unbind(key: string, deviceId: string): Promise<SignedStatus> {
  return post('/api/unbind', { licenseKey: key, deviceHash: deviceId });
}

async function post(path: string, body: unknown): Promise<SignedStatus> {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`server error ${res.status}`);
  }
  return res.json();
}

// Harus sama persis dengan canonical di server (lib/sign.ts): field terurut + JSON tanpa spasi.
function canonical(payload: Record<string, unknown>): Buffer {
  const sorted = Object.fromEntries(
    Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)),
  );
  return Buffer.from(JSON.stringify(sorted), 'utf8');
}

// Jendela offline dihitung dari delta jam monotonic (process.uptime), bukan jam
// dinding, supaya memundurkan jam sistem tidak menambah toleransi.
export function isValidNow(
  s: SignedStatus,
  publicKeys: Record<string, string>,
  receivedAtMonotonic: number,
  nowMonotonic: number,
): boolean {
  const publicKeyPem = publicKeys[s.kid];
  if (!publicKeyPem) return false;
  const { signature, kid: _kid, ...payload } = s;
  const ok = verify(null, canonical(payload), publicKeyPem, Buffer.from(signature, 'base64'));
  if (!ok) return false;
  return nowMonotonic - receivedAtMonotonic <= OFFLINE_TOLERANCE_MS;
}
