import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from './ratelimit.js';

test('createRateLimiter: tolak setelah limit dalam window', () => {
  const lim = createRateLimiter(3, 60_000);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), false);
  assert.equal(lim('ip2'), true);
});
