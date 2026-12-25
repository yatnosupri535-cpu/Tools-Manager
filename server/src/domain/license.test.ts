import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateKey,
  isValidKey,
  isValidDuration,
  computeExpiry,
  effectiveStatus,
  extendExpiry,
} from './license.js';

test('generateKey: pola TM-XXXXX-XXXXX-XXXXX dan tanpa char ambigu', () => {
  const k = generateKey();
  assert.match(k, /^TM-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.ok(!/[01LOI]/.test(k));
});

test('isValidDuration: hanya 1..30', () => {
  assert.equal(isValidDuration(0), false);
  assert.equal(isValidDuration(1), true);
  assert.equal(isValidDuration(30), true);
  assert.equal(isValidDuration(31), false);
  assert.equal(isValidDuration(2.5), false);
});

test('computeExpiry: menambah hari penuh', () => {
  const start = new Date('2026-12-24T10:00:00Z');
  assert.equal(computeExpiry(start, 3).toISOString(), '2026-12-27T10:00:00.000Z');
});

test('effectiveStatus: active yang lewat waktu jadi expired', () => {
  const now = new Date('2026-12-30T00:00:00Z');
  assert.equal(
    effectiveStatus('active', new Date('2026-12-25T00:00:00Z'), now),
    'expired',
  );
  assert.equal(
    effectiveStatus('active', new Date('2027-01-01T00:00:00Z'), now),
    'active',
  );
});

test('extendExpiry: active stack di atas expires_at; expired mulai dari now', () => {
  const now = new Date('2026-12-24T00:00:00Z');
  assert.equal(
    extendExpiry(new Date('2026-12-30T00:00:00Z'), 5, now).toISOString(),
    '2027-01-04T00:00:00.000Z',
  );
  assert.equal(
    extendExpiry(new Date('2026-12-20T00:00:00Z'), 5, now).toISOString(),
    '2026-12-29T00:00:00.000Z',
  );
});
