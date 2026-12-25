import { useState, type FormEvent } from 'react';

export default function ProxyDialog({
  current,
  onClose,
  onSave,
}: {
  current: string | null;
  onClose: () => void;
  onSave: (url: string | null) => void;
}) {
  const [url, setUrl] = useState(current ?? '');

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(url.trim() || null);
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h3>Proxy / VPN</h3>
        <div className="dialog-body">
          <label className="field">
            Alamat proxy (host:port)
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="cth: 123.45.67.89:8080"
              autoFocus
            />
          </label>
          <p className="muted small">Kosongkan untuk mematikan proxy.</p>
        </div>
        <div className="dialog-actions">
          {current && (
            <button type="button" className="danger" onClick={() => onSave(null)}>
              Matikan
            </button>
          )}
          <button type="button" className="ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit">Simpan</button>
        </div>
      </form>
    </div>
  );
}
