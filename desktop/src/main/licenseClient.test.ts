import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { isValidNow } from './licenseClient.js';
import type { SignedStatus } from '../shared/types.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const pub = { default: publicKey.export({ type: 'spki', format: 'pem' }).toString() };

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
  issuedAt: new Date().toISOString(),
  notAfter: new Date(Date.now() + 15 * 60_000).toISOString(),
};
const signature = sign(null, canonical(payload), privateKey).toString('base64');
const s: SignedStatus = { ...payload, signature, kid: 'default' };

// receivedAt/now adalah jam monotonic proses (ms sejak app hidup), bukan jam dinding.
const receivedAt = 1_000_000;

test('isValidNow: ok dalam 15 menit', () => {
  assert.equal(isValidNow(s, pub, receivedAt, receivedAt + 10 * 60_000), true);
});

test('isValidNow: tolak lewat 15 menit — jam dinding mundur tidak menolong', () => {
  assert.equal(isValidNow(s, pub, receivedAt, receivedAt + 16 * 60_000), false);
});

test('isValidNow: tolak signature dipalsukan', () => {
  assert.equal(
    isValidNow({ ...s, expiresAt: '2027-01-01T00:00:00.000Z' }, pub, receivedAt, receivedAt + 10 * 60_000),
    false,
  );
});
