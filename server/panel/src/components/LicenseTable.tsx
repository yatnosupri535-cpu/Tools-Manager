import { useState } from 'react';
import { api, type LicenseRow } from '../api';
import ConfirmDialog from './ConfirmDialog';

const STATUS_LABEL: Record<string, string> = {
  unused: 'Belum aktif',
  active: 'Aktif',
  expired: 'Kedaluwarsa',
  revoked: 'Dicabut',
};

function fmt(d: string | null): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('id-ID');
}

export default function LicenseTable({
  rows,
  onRefresh,
}: {
  rows: LicenseRow[];
  onRefresh: () => void;
}) {
  const [extendTarget, setExtendTarget] = useState<LicenseRow | null>(null);
  const [extendDays, setExtendDays] = useState(7);
  const [resetTarget, setResetTarget] = useState<LicenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LicenseRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function run(fn: () => Promise<void>, success: string) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setMsg(success);
      onRefresh();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setMsg('Key disalin');
    } catch {
      setMsg(key);
    }
  }

  return (
    <>
      {msg && <div className="toast">{msg}</div>}
      <div className="table-scroll">
        <table className="licenses">
          <thead>
            <tr>
              <th>Key</th>
              <th>Member</th>
              <th>Status</th>
              <th>Device</th>
              <th>Aktivasi</th>
              <th>Habis</th>
              <th>Sisa</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <code>{r.key}</code>
                </td>
                <td>{r.memberName || '—'}</td>
                <td>
                  <span className={`badge ${r.status}`}>{STATUS_LABEL[r.status]}</span>
                </td>
                <td>{r.deviceHash ? r.deviceHash.slice(0, 8) : '—'}</td>
                <td>{fmt(r.activatedAt)}</td>
                <td>{fmt(r.expiresAt)}</td>
                <td>{r.remainingDays != null ? `${r.remainingDays} hari` : '—'}</td>
                <td className="actions">
                  <button className="mini" onClick={() => copyKey(r.key)}>
                    Salin
                  </button>
                  <button
                    className="mini"
                    onClick={() => {
                      setExtendTarget(r);
                      setExtendDays(7);
                    }}
                  >
                    Perpanjang
                  </button>
                  {r.deviceHash && (
                    <button className="mini" onClick={() => setResetTarget(r)}>
                      Reset device
                    </button>
                  )}
                  {r.status === 'revoked' ? (
                    <button className="mini" onClick={() => run(() => api.activate(r.id), 'Diaktifkan')}>
                      Aktifkan
                    </button>
                  ) : (
                    r.status !== 'unused' && (
                      <button className="mini danger" onClick={() => run(() => api.revoke(r.id), 'Dicabut')}>
                        Cabut
                      </button>
                    )
                  )}
                  <button className="mini danger" onClick={() => setDeleteTarget(r)}>
                    Hapus
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="empty">
                  Tidak ada lisensi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {extendTarget && (
        <ConfirmDialog
          title="Perpanjang lisensi"
          confirmLabel="Perpanjang"
          busy={busy}
          onCancel={() => setExtendTarget(null)}
          onConfirm={() =>
            run(async () => {
              await api.extend(extendTarget.id, extendDays);
              setExtendTarget(null);
            }, 'Diperpanjang')
          }
        >
          <label className="field">
            Tambah hari (1–30)
            <input
              type="number"
              min={1}
              max={30}
              value={extendDays}
              onChange={(e) => setExtendDays(Number(e.target.value))}
            />
          </label>
          <p className="muted">
            <code>{extendTarget.key}</code>
          </p>
        </ConfirmDialog>
      )}

      {resetTarget && (
        <ConfirmDialog
          title="Reset device"
          confirmLabel="Reset"
          danger
          busy={busy}
          onCancel={() => setResetTarget(null)}
          onConfirm={() =>
            run(async () => {
              await api.resetDevice(resetTarget.id);
              setResetTarget(null);
            }, 'Device di-reset')
          }
        >
          <p>
            Lepas device untuk key <code>{resetTarget.key}</code>? Sisa masa aktif tidak berubah.
          </p>
        </ConfirmDialog>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Hapus lisensi"
          confirmLabel="Hapus"
          danger
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() =>
            run(async () => {
              await api.remove(deleteTarget.id);
              setDeleteTarget(null);
            }, 'Dihapus')
          }
        >
          <p>
            Hapus key <code>{deleteTarget.key}</code> secara permanen?
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
