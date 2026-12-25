export interface LicenseRow {
  id: string;
  key: string;
  memberName: string;
  durationDays: number;
  status: 'unused' | 'active' | 'expired' | 'revoked';
  deviceHash: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  remainingDays: number | null;
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, { credentials: 'include', ...init });
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const b = await res.json();
    return b.error ?? fallback;
  } catch {
    return fallback;
  }
}

async function postOk(path: string, body: unknown): Promise<void> {
  const res = await request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'Operasi gagal'));
}

export const api = {
  async login(username: string, password: string): Promise<void> {
    const res = await request('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'Login gagal'));
  },
  async logout(): Promise<void> {
    await request('/api/admin/logout', { method: 'POST' });
  },
  async me(): Promise<{ username: string }> {
    const res = await request('/api/admin/me');
    if (!res.ok) throw new Error('belum login');
    return res.json();
  },
  async listLicenses(q: { search?: string; status?: string; page?: number }): Promise<{
    rows: LicenseRow[];
    total: number;
  }> {
    const params = new URLSearchParams();
    if (q.search) params.set('search', q.search);
    if (q.status) params.set('status', q.status);
    if (q.page) params.set('page', String(q.page));
    const res = await request(`/api/admin/licenses?${params}`);
    if (!res.ok) throw new Error(await errorMessage(res, 'Gagal memuat lisensi'));
    return res.json();
  },
  async generate(p: { memberName?: string; count: number; durationDays: number }): Promise<{
    keys: string[];
  }> {
    const res = await request('/api/admin/licenses', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(p),
    });
    if (!res.ok) throw new Error(await errorMessage(res, 'Gagal generate'));
    return res.json();
  },
  extend(id: string, days: number): Promise<void> {
    return postOk(`/api/admin/licenses/${id}/extend`, { days });
  },
  resetDevice(id: string): Promise<void> {
    return postOk(`/api/admin/licenses/${id}/reset-device`, {});
  },
  revoke(id: string): Promise<void> {
    return postOk(`/api/admin/licenses/${id}/revoke`, {});
  },
  activate(id: string): Promise<void> {
    return postOk(`/api/admin/licenses/${id}/activate`, {});
  },
  async remove(id: string): Promise<void> {
    const res = await request(`/api/admin/licenses/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorMessage(res, 'Gagal menghapus'));
  },
  async exportCsv(): Promise<Blob> {
    const res = await request('/api/admin/licenses/export.csv');
    if (!res.ok) throw new Error(await errorMessage(res, 'Gagal ekspor'));
    return res.blob();
  },
};
