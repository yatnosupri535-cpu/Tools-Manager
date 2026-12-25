import type { FastifyInstance } from 'fastify';
import { getAdmin } from './admin.js';
import {
  generateLicenses,
  listLicenses,
  extendLicense,
  resetDevice,
  revokeLicense,
  activateLicense,
  deleteLicense,
  exportCsv,
} from '../services/licenses.js';

export function licenseRoutes(app: FastifyInstance): void {
  app.register(async (api) => {
    api.addHook('preHandler', async (req, reply) => {
      const admin = await getAdmin(req);
      if (!admin) return reply.code(401).send({ error: 'belum login' });
    });

    api.post('/api/admin/licenses', async (req, reply) => {
      const body = req.body as { memberName?: string; count?: number; durationDays?: number };
      if (!body.durationDays) return reply.code(400).send({ error: 'durationDays wajib' });
      try {
        const result = await generateLicenses({
          memberName: body.memberName,
          count: body.count ?? 1,
          durationDays: body.durationDays,
        });
        return { keys: result.map((r) => r.key) };
      } catch (e: any) {
        return reply.code(400).send({ error: e.message });
      }
    });

    // static dulu sebelum rute :id
    api.get('/api/admin/licenses/export.csv', async (_req, reply) => {
      const csv = await exportCsv();
      reply.header('content-type', 'text/csv; charset=utf-8');
      reply.header('content-disposition', 'attachment; filename="lisensi.csv"');
      return csv;
    });

    api.get('/api/admin/licenses', async (req) => {
      const q = req.query as { search?: string; status?: string; page?: string; pageSize?: string };
      const { rows, total } = await listLicenses({
        search: q.search,
        status: q.status as any,
        page: Number(q.page ?? 1),
        pageSize: Number(q.pageSize ?? 25),
      });
      return { rows, total };
    });

    api.post('/api/admin/licenses/:id/extend', async (req, reply) => {
      const { id } = req.params as { id: string };
      const { days } = req.body as { days?: number };
      if (!days) return reply.code(400).send({ error: 'days wajib' });
      try {
        await extendLicense(id, days);
        return { ok: true };
      } catch (e: any) {
        return reply.code(400).send({ error: e.message });
      }
    });

    api.post('/api/admin/licenses/:id/reset-device', async (req, reply) => {
      const { id } = req.params as { id: string };
      try {
        await resetDevice(id);
        return { ok: true };
      } catch (e: any) {
        return reply.code(400).send({ error: e.message });
      }
    });

    api.post('/api/admin/licenses/:id/revoke', async (req, reply) => {
      const { id } = req.params as { id: string };
      await revokeLicense(id);
      return { ok: true };
    });

    api.post('/api/admin/licenses/:id/activate', async (req, reply) => {
      const { id } = req.params as { id: string };
      await activateLicense(id);
      return { ok: true };
    });

    api.delete('/api/admin/licenses/:id', async (req) => {
      const { id } = req.params as { id: string };
      await deleteLicense(id);
      return { ok: true };
    });
  });
}
