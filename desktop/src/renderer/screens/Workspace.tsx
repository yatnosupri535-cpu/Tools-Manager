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
    </div>
  );
}
