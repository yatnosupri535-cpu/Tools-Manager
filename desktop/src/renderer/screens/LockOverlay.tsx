import { useState, type FormEvent } from 'react';

export default function LockOverlay({ reason }: { reason: string }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function reactivate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await window.api.activateKey(key.trim());
      if (!res.ok) setError(res.reason);
    } catch (err: any) {
      setError(err.message ?? 'Gagal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lock">
      <h2>Aplikasi terkunci</h2>
      <p className="lock-reason">{reason}</p>
      <form onSubmit={reactivate}>
        <input
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Masukkan lisensi baru"
        />
        {error && <div className="error">{error}</div>}
        <button type="submit" disabled={busy}>
          {busy ? 'Memproses…' : 'Aktifkan ulang'}
        </button>
      </form>
    </div>
  );
}
