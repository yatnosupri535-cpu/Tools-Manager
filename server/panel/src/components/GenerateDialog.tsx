import { useState, type FormEvent } from 'react';
import { api } from '../api';

export default function GenerateDialog({
  onClose,
  onGenerated,
}: {
  onClose: () => void;
  onGenerated: () => void;
}) {
  const [memberName, setMemberName] = useState('');
  const [count, setCount] = useState(1);
  const [durationDays, setDurationDays] = useState(7);
  const [keys, setKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.generate({
        memberName: memberName || undefined,
        count,
        durationDays,
      });
      setKeys(res.keys);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(keys.join('\n'));
    } catch {
      /* abaikan */
    }
  }

  if (keys.length > 0) {
    return (
      <div className="overlay" onClick={onClose}>
        <div className="dialog" onClick={(e) => e.stopPropagation()}>
          <h3>Lisensi dibuat ({keys.length})</h3>
          <div className="dialog-body">
            <textarea readOnly value={keys.join('\n')} rows={Math.min(12, keys.length)} />
          </div>
          <div className="dialog-actions">
            <button className="ghost" onClick={copyAll}>
              Salin semua
            </button>
            <button
              onClick={() => {
                onGenerated();
                onClose();
              }}
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h3>Generate lisensi</h3>
        <div className="dialog-body">
          <label className="field">
            Nama member
            <input
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="(opsional)"
            />
          </label>
          <label className="field">
            Jumlah
            <input
              type="number"
              min={1}
              max={500}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>
          <label className="field">
            Masa aktif (hari, 1–30)
            <input
              type="number"
              min={1}
              max={30}
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
            />
          </label>
          {error && <div className="error">{error}</div>}
        </div>
        <div className="dialog-actions">
          <button type="button" className="ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit" disabled={busy}>
            {busy ? 'Membuat…' : 'Generate'}
          </button>
        </div>
      </form>
    </div>
  );
}
