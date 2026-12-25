import type { FastifyInstance, FastifyRequest } from 'fastify';
import { signAdminToken, verifyAdminToken, verifyPassword } from '../auth/admin.js';
import { getSql } from '../db.js';
import { createRateLimiter } from '../lib/ratelimit.js';

const loginLimiter = createRateLimiter(5, 60_000);

export async function getAdmin(req: FastifyRequest): Promise<{ id: string; username: string } | null> {
  const token = (req as any).cookies?.admin_token;
  if (!token) return null;
  const payload = await verifyAdminToken(token);
  if (!payload) return null;
  const rows = await getSql()`SELECT id, username FROM admins WHERE id = ${payload.id}`;
  return rows[0] ? { id: rows[0].id, username: rows[0].username } : null;
}

export function adminRoutes(app: FastifyInstance): void {
  app.post('/api/admin/login', async (req, reply) => {
    const body = req.body as { username?: string; password?: string };
    if (!body.username || !body.password) {
      return reply.code(400).send({ error: 'username dan password wajib' });
    }
    if (!loginLimiter((req.ips && req.ips[0]) || req.ip)) {
      return reply.code(429).send({ error: 'terlalu banyak percobaan, coba lagi nanti' });
    }
    const rows = await getSql()`SELECT id, password_hash FROM admins WHERE username = ${body.username}`;
    const admin = rows[0];
    if (!admin || !(await verifyPassword(body.password, admin.password_hash))) {
      return reply.code(401).send({ error: 'username atau password salah' });
    }
    const token = await signAdminToken(admin.id);
    reply.setCookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 12 * 3600,
      secure: process.env.NODE_ENV === 'production',
    });
    return { ok: true };
  });

  app.post('/api/admin/logout', async (_req, reply) => {
    reply.clearCookie('admin_token', { path: '/' });
    return { ok: true };
  });

  app.get('/api/admin/me', async (req, reply) => {
    const admin = await getAdmin(req);
    if (!admin) return reply.code(401).send({ error: 'belum login' });
    return { username: admin.username };
  });
}
