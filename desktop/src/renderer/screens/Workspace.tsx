import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | null>(null);

  const reportBounds = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.api.setBounds({ x: r.x, y: r.y, width: r.width, height: r.height });
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }

  useEffect(() => {
    window.api.listApps().then(setApps);
  }, []);

  useEffect(() => {
    reportBounds();
    const el = contentRef.current;
    if (!el) return;
    const ro = new ResizeObserver(reportBounds);
    ro.observe(el);
    window.addEventListener('resize', reportBounds);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', reportBounds);
    };
  }, [reportBounds]);

  // Re-lapor bounds saat tab / sidebar berubah (posisi & ukuran konten berubah).
  useEffect(() => {
    requestAnimationFrame(reportBounds);
  }, [tabs, sidebarOpen, reportBounds]);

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
    const isEdit = Boolean(dialog.editing);
    setApps(await window.api.upsertApp(entry));
    setDialog({ open: false, editing: null });
    showToast(isEdit ? 'Tool diperbarui' : 'Tool ditambahkan');
  }

  async function remove(a: AppEntry) {
    setApps(await window.api.deleteApp(a.id));
    showToast('Tool dihapus');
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
        <div className="header-left">
          <button
            className="ghost icon-btn"
            title={sidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            ☰
          </button>
          <span className="brand">Tools Manager</span>
        </div>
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
        {sidebarOpen && (
          <Sidebar
            apps={apps}
            onAdd={() => setDialog({ open: true, editing: null })}
            onEdit={(a) => setDialog({ open: true, editing: a })}
            onDelete={remove}
            onOpen={open}
          />
        )}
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
      {toast && <div className="toast-top">{toast}</div>}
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
