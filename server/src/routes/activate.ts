import type { FastifyInstance } from 'fastify';
import { activate, check, unbind } from '../services/activation.js';
import { createRateLimiter } from '../lib/ratelimit.js';

const activateLimiter = createRateLimiter(10, 60_000);

export function activateRoutes(app: FastifyInstance): void {
  app.post('/api/activate', async (req, reply) => {
    const body = req.body as { licenseKey?: string; deviceHash?: string };
    if (!body.licenseKey || !body.deviceHash) {
      return reply.code(400).send({ error: 'licenseKey dan deviceHash wajib' });
    }
    if (!activateLimiter(body.licenseKey)) {
      return reply.code(429).send({ error: 'terlalu banyak percobaan aktivasi' });
    }
    return activate({ licenseKey: body.licenseKey, deviceHash: body.deviceHash });
  });

  app.post('/api/check', async (req, reply) => {
    const body = req.body as { licenseKey?: string; deviceHash?: string };
    if (!body.licenseKey || !body.deviceHash) {
      return reply.code(400).send({ error: 'licenseKey dan deviceHash wajib' });
    }
    return check({ licenseKey: body.licenseKey, deviceHash: body.deviceHash });
  });

  app.post('/api/unbind', async (req, reply) => {
    const body = req.body as { licenseKey?: string; deviceHash?: string };
    if (!body.licenseKey || !body.deviceHash) {
      return reply.code(400).send({ error: 'licenseKey dan deviceHash wajib' });
    }
    if (!activateLimiter(body.licenseKey)) {
      return reply.code(429).send({ error: 'terlalu banyak percobaan' });
    }
    return unbind({ licenseKey: body.licenseKey, deviceHash: body.deviceHash });
  });
}
