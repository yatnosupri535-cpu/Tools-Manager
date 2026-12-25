import test from 'node:test';
import assert from 'node:assert/strict';
import { decideActivation, decideCheck } from './activation.js';

const now = new Date('2026-12-24T10:00:00Z');

test('decideActivation: unused → bind', () => {
  const d = decideActivation(
    { status: 'unused', deviceHash: null, expiresAt: null, durationDays: 7 },
    'h1',
    now,
  );
  assert.equal(d.outcome, 'bind');
  if (d.outcome === 'bind') {
    assert.equal(d.expiresAt.toISOString(), '2026-12-31T10:00:00.000Z');
  }
});

test('decideActivation: active + device sama → ok', () => {
  const d = decideActivation(
    { status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 },
    'h1',
    now,
  );
  assert.equal(d.outcome, 'ok');
});

test('decideActivation: active + device beda → device_mismatch', () => {
  const d = decideActivation(
    { status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 },
    'h2',
    now,
  );
  assert.equal(d.outcome, 'device_mismatch');
});

test('decideActivation: active + device kosong (di-reset) → bind ulang, sisa waktu tetap', () => {
  const d = decideActivation(
    { status: 'active', deviceHash: null, expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 },
    'h2',
    now,
  );
  assert.equal(d.outcome, 'bind');
  if (d.outcome === 'bind') {
    assert.equal(d.expiresAt.toISOString(), '2026-12-30T00:00:00.000Z');
  }
});

test('decideActivation: revoked → revoked', () => {
  const d = decideActivation(
    { status: 'revoked', deviceHash: null, expiresAt: null, durationDays: 7 },
    'h1',
    now,
  );
  assert.equal(d.outcome, 'revoked');
});

test('decideCheck: device beda setelah reset → device_mismatch', () => {
  const d = decideCheck(
    { status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z') },
    'h2',
    now,
  );
  assert.equal(d.outcome, 'device_mismatch');
});

test('decideActivation: active + device null + expiresAt null (korup) → bind dengan durasi, tidak throw', () => {
  const d = decideActivation(
    { status: 'active', deviceHash: null, expiresAt: null, durationDays: 7 },
    'h1',
    now,
  );
  assert.equal(d.outcome, 'bind');
  if (d.outcome === 'bind') {
    assert.equal(d.expiresAt.toISOString(), '2026-12-31T10:00:00.000Z');
  }
});
