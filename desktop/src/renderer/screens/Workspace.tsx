import { useEffect, useRef, useState } from 'react';
import Sidebar from '../components/Sidebar';
import ToolDialog from '../components/ToolDialog';
import TabBar, { type TabInfo } from '../components/TabBar';
import type { AppEntry } from '../../shared/types';

export default function Workspace({ onLogout }: { onLogout: () => void }) {
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; editing: AppEntry | null }>({
    open: false,
    editing: null,
  });
  const [showUnbind, setShowUnbind] = useState(false);
  const [clearSessions, setClearSessions] = useState(true);
  const [unbindBusy, setUnbindBusy] = useState(false);
  const [unbindError, setUnbindError] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.api.listApps().then(setApps);
  }, []);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      window.api.setBounds({ x: r.x, y: r.y, width: r.width, height: r.height });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener('resize', report);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', report);
    };
  }, []);

  async function open(app: AppEntry, profileId = 'default') {
    if (app.kind === 'desktop') {
      if (app.exePath) await window.api.launchApp(app.exePath);
      return;
    }
    const id = await window.api.openTab(app, profileId);
    if (!id) return;
    setTabs((prev) => [...prev, { id, app, profileId, title: app.name }]);
    setActiveId(id);
  }

  function focus(id: string) {
    setActiveId(id);
    window.api.focusTab(id);
  }

  function close(id: string) {
    setTabs((prev) => prev.filter((t) => t.id !== id));
    window.api.closeTab(id);
    setActiveId((cur) => (cur === id ? null : cur));
  }

  async function addAccount() {
    const active = tabs.find((t) => t.id === activeId);
    if (!active || active.app.kind !== 'web') return;
    const pid = await window.api.addProfile(active.app.id);
    await open(active.app, pid);
  }

  function openExternal(url: string) {
    window.api.openExternal(url);
  }

  async function save(entry: AppEntry) {
    setApps(await window.api.upsertApp(entry));
    setDialog({ open: false, editing: null });
  }

  async function remove(a: AppEntry) {
    setApps(await window.api.deleteApp(a.id));
  }

  async function doUnbind() {
    setUnbindBusy(true);
    setUnbindError('');
    const res = await window.api.unbindDevice(clearSessions);
    if (!res.ok) {
      setUnbindError(res.reason);
      setUnbindBusy(false);
      return;
    }
    setUnbindBusy(false);
    setShowUnbind(false);
  }

  return (
    <div className="workspace">
      <header>
        <span className="brand">Tools Manager</span>
        <div className="header-actions">
          <button
            className="ghost"
            onClick={() => {
              setShowUnbind(true);
              setClearSessions(true);
              setUnbindError('');
            }}
          >
            Lepas Perangkat
          </button>
          <button className="ghost" onClick={onLogout}>
            Ganti lisensi
          </button>
        </div>
      </header>
      <div className="layout">
        <Sidebar
          apps={apps}
          onAdd={() => setDialog({ open: true, editing: null })}
          onEdit={(a) => setDialog({ open: true, editing: a })}
          onDelete={remove}
          onOpen={open}
        />
        <div className="main">
          <TabBar
            tabs={tabs}
            activeId={activeId}
            onFocus={focus}
            onClose={close}
            onOpenExternal={openExternal}
            onAddAccount={addAccount}
          />
          <div className="content" ref={contentRef}>
            {tabs.length === 0 && <p className="muted">Pilih tool di kiri untuk membuka.</p>}
          </div>
        </div>
      </div>
      {dialog.open && (
        <ToolDialog
          initial={dialog.editing}
          onClose={() => setDialog({ open: false, editing: null })}
          onSave={save}
        />
      )}
      {showUnbind && (
        <div className="overlay" onClick={() => setShowUnbind(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>Lepas perangkat</h3>
            <div className="dialog-body">
              <p>
                Lisensi akan dilepas dari perangkat ini dan bisa dipasang di device lain.
                Sisa masa aktif tidak berubah.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={clearSessions}
                  onChange={(e) => setClearSessions(e.target.checked)}
                />
                Hapus semua sesi login di perangkat ini
              </label>
              {unbindError && <div className="error">{unbindError}</div>}
            </div>
            <div className="dialog-actions">
              <button className="ghost" onClick={() => setShowUnbind(false)}>
                Batal
              </button>
              <button className="danger" disabled={unbindBusy} onClick={doUnbind}>
                {unbindBusy ? 'Melepas…' : 'Lepas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
