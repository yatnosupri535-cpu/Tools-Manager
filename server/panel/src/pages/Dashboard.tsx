import { useCallback, useEffect, useState } from 'react';
import { api, type LicenseRow } from '../api';
import LicenseTable from '../components/LicenseTable';

const PAGE_SIZE = 25;

export default function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [rows, setRows] = useState<LicenseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.listLicenses({ search, status, page });
      setRows(res.rows);
      setTotal(res.total);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [search, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="dashboard">
      <header>
        <h1>Panel Admin</h1>
        <button className="ghost" onClick={onLogout}>
          Keluar
        </button>
      </header>
      <main>
        <div className="toolbar">
          <input
            placeholder="Cari key / member…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua status</option>
            <option value="unused">Belum aktif</option>
            <option value="active">Aktif</option>
            <option value="expired">Kedaluwarsa</option>
            <option value="revoked">Dicabut</option>
          </select>
        </div>
        {error && <div className="error">{error}</div>}
        <LicenseTable rows={rows} onRefresh={load} />
        <div className="pagination">
          <button className="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹ Sebelumnya
          </button>
          <span>
            Halaman {page} / {pages} · {total} lisensi
          </span>
          <button className="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Berikutnya ›
          </button>
        </div>
      </main>
    </div>
  );
}
