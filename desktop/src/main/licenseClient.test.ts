import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { isValidNow } from './licenseClient.js';
import type { SignedStatus } from '../shared/types.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const pub = { default: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
const issued = new Date('2026-12-24T10:00:00Z').getTime();

function canonical(payload: Record<string, unknown>): Buffer {
  const sorted = Object.fromEntries(
    Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)),
  );
  return Buffer.from(JSON.stringify(sorted), 'utf8');
}

const payload = {
  key: 'TM-AAAAA-AAAAA-AAAAA',
  status: 'ok',
  deviceBound: true,
  expiresAt: null,
  issuedAt: new Date(issued).toISOString(),
  notAfter: new Date(issued + 15 * 60_000).toISOString(),
};
const signature = sign(null, canonical(payload), privateKey).toString('base64');
const s: SignedStatus = { ...payload, signature, kid: 'default' };

test('isValidNow: ok dalam 15 menit monotonic', () => {
  assert.equal(isValidNow(s, pub, issued + 10 * 60_000), true);
});

test('isValidNow: tolak walau jam dinding dimundurkan (monotonic tetap maju)', () => {
  assert.equal(isValidNow(s, pub, issued + 16 * 60_000), false);
});

test('isValidNow: tolak signature dipalsukan', () => {
  assert.equal(
    isValidNow({ ...s, expiresAt: '2027-01-01T00:00:00.000Z' }, pub, issued + 10 * 60_000),
    false,
  );
});
