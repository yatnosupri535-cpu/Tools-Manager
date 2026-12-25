import { useEffect, useRef, useState } from 'react';
import Sidebar from '../components/Sidebar';
import ToolDialog from '../components/ToolDialog';
import ProxyDialog from '../components/ProxyDialog';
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
  const [proxy, setProxy] = useState<string | null>(null);
  const [showProxy, setShowProxy] = useState(false);
  const toastTimer = useRef<number | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }

  useEffect(() => {
    window.api.listApps().then(setApps);
    window.api.getProxy().then(setProxy);
  }, []);

  // Kirim state layout ke main — main yang hitung posisi view web dari ukuran
  // jendela (bukan diukur dari DOM, yang gak reliable di WebContentsView).
  useEffect(() => {
    window.api.setLayout({
      sidebarOpen,
      hasTabs: tabs.length > 0,
      overlayOpen: dialog.open || showUnbind,
    });
  }, [sidebarOpen, tabs, dialog.open, showUnbind]);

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

  async function saveProxy(url: string | null) {
    const p = await window.api.setProxy(url);
    setProxy(p);
    setShowProxy(false);
    showToast(p ? 'Proxy aktif' : 'Proxy dimatikan');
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
      <div className="layout">
        {sidebarOpen ? (
          <Sidebar
            apps={apps}
            onAdd={() => setDialog({ open: true, editing: null })}
            onEdit={(a) => setDialog({ open: true, editing: a })}
            onDelete={remove}
            onOpen={open}
            onToggleSidebar={() => setSidebarOpen(false)}
            onUnbind={() => {
              setShowUnbind(true);
              setClearSessions(true);
              setUnbindError('');
            }}
            onLogout={onLogout}
            proxy={proxy}
            onOpenProxy={() => setShowProxy(true)}
          />
        ) : (
          <button
            className="floating-toggle"
            title="Tampilkan sidebar"
            onClick={() => setSidebarOpen(true)}
          >
            ☰
          </button>
        )}
        <div className="main">
          <TabBar
            tabs={tabs}
            activeId={activeId}
            onFocus={focus}
            onClose={close}
            onAddAccount={addAccount}
          />
          <div className="content">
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
      {showProxy && (
        <ProxyDialog
          current={proxy}
          onClose={() => setShowProxy(false)}
          onSave={saveProxy}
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
