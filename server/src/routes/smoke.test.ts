import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';

const app = await buildApp();

function post(url: string) {
  return app.inject({
    method: 'POST',
    url,
    headers: { 'content-type': 'application/json' },
    payload: JSON.stringify({}),
  });
}

test('POST /api/activate tanpa field → 400', async () => {
  const res = await post('/api/activate');
  assert.equal(res.statusCode, 400);
});

test('POST /api/check tanpa field → 400', async () => {
  const res = await post('/api/check');
  assert.equal(res.statusCode, 400);
});

test('POST /api/admin/login tanpa field → 400', async () => {
  const res = await post('/api/admin/login');
  assert.equal(res.statusCode, 400);
});

test('GET /api/admin/me tanpa cookie → 401', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/admin/me' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/admin/licenses tanpa login → 401', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/admin/licenses' });
  assert.equal(res.statusCode, 401);
});

test('GET / menyajikan panel admin (static)', async () => {
  const res = await app.inject({ method: 'GET', url: '/' });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-type'] ?? '', /text\/html/);
});
