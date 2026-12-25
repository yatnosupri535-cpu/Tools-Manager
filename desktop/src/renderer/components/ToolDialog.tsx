import { useState, type FormEvent } from 'react';
import type { AppEntry } from '../../shared/types';

export default function ToolDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: AppEntry | null;
  onClose: () => void;
  onSave: (entry: AppEntry) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<'web' | 'desktop'>(initial?.kind ?? 'web');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [exePath, setExePath] = useState(initial?.exePath ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');

  function submit(e: FormEvent) {
    e.preventDefault();
    const entry: AppEntry = {
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      kind,
      category: category.trim() || undefined,
      ...(kind === 'web' ? { url: url.trim() } : { exePath: exePath.trim() }),
    };
    onSave(entry);
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h3>{initial ? 'Edit tool' : 'Tambah tool'}</h3>
        <div className="dialog-body">
          <label className="field">
            Nama
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label className="field">
            Jenis
            <select value={kind} onChange={(e) => setKind(e.target.value as 'web' | 'desktop')}>
              <option value="web">Aplikasi web (URL)</option>
              <option value="desktop">Program desktop (.exe)</option>
            </select>
          </label>
          {kind === 'web' ? (
            <label className="field">
              URL
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            </label>
          ) : (
            <label className="field">
              Lokasi .exe
              <input
                value={exePath}
                onChange={(e) => setExePath(e.target.value)}
                placeholder="C:\Program Files\…\app.exe"
              />
            </label>
          )}
          <label className="field">
            Kategori (opsional)
            <input value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
        </div>
        <div className="dialog-actions">
          <button type="button" className="ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit">Simpan</button>
        </div>
      </form>
    </div>
  );
}
