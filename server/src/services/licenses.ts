import { getSql } from '../db.js';
import { generateKey, isValidDuration, extendExpiry, effectiveStatus, type LicenseStatus } from '../domain/license.js';

export interface LicenseRow {
  id: string;
  key: string;
  memberName: string;
  durationDays: number;
  status: LicenseStatus;
  deviceHash: string | null;
  activatedAt: Date | null;
  expiresAt: Date | null;
  remainingDays: number | null;
}

export async function generateLicenses(p: {
  memberName?: string;
  count: number;
  durationDays: number;
}): Promise<{ key: string }[]> {
  if (!isValidDuration(p.durationDays)) throw new Error('duration_days_out_of_range');
  if (!Number.isInteger(p.count) || p.count < 1 || p.count > 500) {
    throw new Error('count_out_of_range');
  }
  const sql = getSql();
  const rows = Array.from({ length: p.count }, () => ({
    key: generateKey(),
    member_name: p.memberName ?? '',
    duration_days: p.durationDays,
  }));
  await sql`INSERT INTO licenses ${sql(rows, 'key', 'member_name', 'duration_days')}`;
  return rows.map((r) => ({ key: r.key }));
}

function toRow(r: any, now: Date): LicenseRow {
  const status = effectiveStatus(r.status, r.expires_at, now);
  const remainingDays =
    r.expires_at && status === 'active'
      ? Math.ceil((r.expires_at.getTime() - now.getTime()) / 86_400_000)
      : null;
  return {
    id: r.id,
    key: r.key,
    memberName: r.member_name,
    durationDays: r.duration_days,
    status,
    deviceHash: r.device_hash,
    activatedAt: r.activated_at,
    expiresAt: r.expires_at,
    remainingDays,
  };
}

// ponytail: fetch semua lalu filter/paginasi di JS. Cukup untuk ratusan baris;
// pindah ke WHERE + LIMIT/OFFSET di SQL saat jumlah > beberapa ribu.
export async function listLicenses(q: {
  search?: string;
  status?: LicenseStatus;
  page: number;
  pageSize: number;
}): Promise<{ rows: LicenseRow[]; total: number }> {
  const sql = getSql();
  const search = q.search?.trim();
  const dbRows = search
    ? await sql`
        SELECT * FROM licenses
        WHERE key ILIKE ${'%' + search + '%'} OR member_name ILIKE ${'%' + search + '%'}
        ORDER BY created_at DESC
      `
    : await sql`SELECT * FROM licenses ORDER BY created_at DESC`;

  const now = new Date();
  let rows = dbRows.map((r) => toRow(r, now));
  if (q.status) rows = rows.filter((r) => r.status === q.status);

  const total = rows.length;
  const page = Math.max(1, q.page);
  const pageSize = Math.min(100, Math.max(1, q.pageSize));
  const start = (page - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), total };
}

export async function extendLicense(id: string, days: number): Promise<void> {
  if (!isValidDuration(days)) throw new Error('duration_days_out_of_range');
  const sql = getSql();
  const rows = await sql`SELECT status, expires_at FROM licenses WHERE id = ${id}`;
  if (!rows[0]) throw new Error('not_found');
  const lic = rows[0];
  if (lic.status === 'revoked') throw new Error('must_activate_first');
  if (lic.status === 'unused') {
    // belum aktif: ubah durasi grant (1–30), bukan stack
    await sql`UPDATE licenses SET duration_days = ${days}, updated_at = now() WHERE id = ${id}`;
    return;
  }
  const newExpiry = extendExpiry(lic.expires_at, days, new Date());
  await sql`UPDATE licenses SET expires_at = ${newExpiry}, status = 'active', updated_at = now() WHERE id = ${id}`;
}

export async function resetDevice(id: string): Promise<void> {
  const sql = getSql();
  const rows = await sql`SELECT id, device_hash FROM licenses WHERE id = ${id}`;
  if (!rows[0]) throw new Error('not_found');
  if (rows[0].device_hash) {
    await sql.begin(async (tx) => {
      await tx`UPDATE device_bindings SET unbound_at = now() WHERE license_id = ${id} AND unbound_at IS NULL`;
      await tx`UPDATE licenses SET device_hash = NULL, updated_at = now() WHERE id = ${id}`;
    });
  }
  // expires_at sengaja tidak diubah (sisa masa aktif tidak reset)
}

export async function revokeLicense(id: string): Promise<void> {
  await getSql()`UPDATE licenses SET status = 'revoked', updated_at = now() WHERE id = ${id}`;
}

export async function activateLicense(id: string): Promise<void> {
  const sql = getSql();
  const rows = await sql`SELECT expires_at FROM licenses WHERE id = ${id}`;
  if (!rows[0]) throw new Error('not_found');
  // Cegah state korup: aktifkan lisensi yang belum pernah aktif (expires_at NULL)
  // akan menghasilkan 'active' tanpa expiry → crash di activation. Tolak.
  if (rows[0].expires_at === null) throw new Error('never_activated');
  await sql`UPDATE licenses SET status = 'active', updated_at = now() WHERE id = ${id}`;
}

export async function deleteLicense(id: string): Promise<void> {
  await getSql()`DELETE FROM licenses WHERE id = ${id}`;
}

function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

export async function exportCsv(): Promise<string> {
  const sql = getSql();
  const rows = await sql`SELECT * FROM licenses ORDER BY created_at ASC`;
  const now = new Date();
  const header = ['key', 'member_name', 'status', 'device_hash', 'activated_at', 'expires_at', 'remaining_days'];
  const lines = rows.map((r) => {
    const status = effectiveStatus(r.status, r.expires_at, now);
    const remaining =
      r.expires_at && status === 'active'
        ? Math.ceil((r.expires_at.getTime() - now.getTime()) / 86_400_000)
        : '';
    return [
      r.key,
      r.member_name,
      status,
      r.device_hash ?? '',
      r.activated_at ? r.activated_at.toISOString() : '',
      r.expires_at ? r.expires_at.toISOString() : '',
      String(remaining),
    ]
      .map(csvEscape)
      .join(',');
  });
  return [header.join(','), ...lines].join('\n');
}
