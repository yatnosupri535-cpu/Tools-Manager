import { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import ToolDialog from '../components/ToolDialog';
import type { AppEntry } from '../../shared/types';

export default function Workspace({ onLogout }: { onLogout: () => void }) {
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [dialog, setDialog] = useState<{ open: boolean; editing: AppEntry | null }>({
    open: false,
    editing: null,
  });

  useEffect(() => {
    window.api.listApps().then(setApps);
  }, []);

  async function save(entry: AppEntry) {
    setApps(await window.api.upsertApp(entry));
    setDialog({ open: false, editing: null });
  }

  async function remove(a: AppEntry) {
    setApps(await window.api.deleteApp(a.id));
  }

  return (
    <div className="workspace">
      <header>
        <span className="brand">Tools Manager</span>
        <button className="ghost" onClick={onLogout}>
          Ganti lisensi
        </button>
      </header>
      <div className="layout">
        <Sidebar
          apps={apps}
          onAdd={() => setDialog({ open: true, editing: null })}
          onEdit={(a) => setDialog({ open: true, editing: a })}
          onDelete={remove}
          onOpen={() => {}}
        />
        <main className="content">
          <p className="muted">Pilih tool di kiri. Tab dibuka di tahap berikutnya.</p>
        </main>
      </div>
      {dialog.open && (
        <ToolDialog
          initial={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
          onSave={save}
        />
      )}
    </div>
  );
}
