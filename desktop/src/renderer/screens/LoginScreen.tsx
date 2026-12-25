import { useState, type FormEvent } from 'react';

export default function LoginScreen() {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await window.api.activateKey(key.trim());
      if (!res.ok) setError(res.reason);
    } catch (err: any) {
      setError(err.message ?? 'Gagal aktivasi');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <form className="login" onSubmit={submit}>
        <h1>Tools Manager</h1>
        <p className="sub">Masukkan lisensi untuk melanjutkan</p>
        <input
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="TM-XXXXX-XXXXX-XXXXX"
          autoFocus
        />
        {error && <div className="error">{error}</div>}
        <button type="submit" disabled={busy}>
          {busy ? 'Memproses…' : 'Aktifkan'}
        </button>
      </form>
    </div>
  );
}
