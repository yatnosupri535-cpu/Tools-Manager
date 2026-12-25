import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, signStatus, verifyStatus, type SignedStatus } from './sign.js';

const { publicKeyPem, privateKeyPem } = generateKeyPair();
const base = {
  key: 'TM-AAAAA-AAAAA-AAAAA',
  status: 'ok',
  deviceBound: true,
  expiresAt: '2026-12-30T00:00:00.000Z',
  issuedAt: '2026-12-24T10:00:00.000Z',
  notAfter: '2026-12-24T10:15:00.000Z',
} as const;

test('verifyStatus: signature valid + dalam jendela', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { default: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), true);
});

test('verifyStatus: tolak signature dipalsukan', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  const tampered = { ...s, expiresAt: '2027-01-01T00:00:00.000Z' } as SignedStatus;
  assert.equal(verifyStatus(tampered, { default: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), false);
});

test('verifyStatus: tolak lewat notAfter', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { default: publicKeyPem }, new Date('2026-12-24T10:16:00.000Z')), false);
});

test('verifyStatus: tolak kid tidak dikenal', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { other: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), false);
});
