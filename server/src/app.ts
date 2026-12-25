import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { adminRoutes } from './routes/admin.js';
import { activateRoutes } from './routes/activate.js';
import { licenseRoutes } from './routes/licenses.js';

export async function buildApp(opts: { logger?: boolean } = {}) {
  // trustProxy: di belakang PaaS (Railway/Fly/Render), req.ip adalah IP proxy;
  // pakai req.ips[0] untuk IP asli klien.
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: true });

  await app.register(cookie);
  app.register(activateRoutes);
  app.register(adminRoutes);
  app.register(licenseRoutes);

  const panelDist = join(dirname(fileURLToPath(import.meta.url)), '..', 'panel', 'dist');
  if (existsSync(panelDist)) {
    await app.register(fastifyStatic, { root: panelDist, prefix: '/' });
  }

  return app;
}
