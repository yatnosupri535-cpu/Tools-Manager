import { useMemo, useState } from 'react';
import type { AppEntry } from '../../shared/types';

export default function Sidebar({
  apps,
  onAdd,
  onEdit,
  onDelete,
  onOpen,
  onToggleSidebar,
  onUnbind,
  onLogout,
  proxy,
  onOpenProxy,
}: {
  apps: AppEntry[];
  onAdd: () => void;
  onEdit: (a: AppEntry) => void;
  onDelete: (a: AppEntry) => void;
  onOpen: (a: AppEntry) => void;
  onToggleSidebar: () => void;
  onUnbind: () => void;
  onLogout: () => void;
  proxy: string | null;
  onOpenProxy: () => void;
}) {
  const [search, setSearch] = useState('');

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q ? apps.filter((a) => a.name.toLowerCase().includes(q)) : apps;
    const map = new Map<string, AppEntry[]>();
    for (const a of filtered) {
      const cat = a.category || 'Lainnya';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(a);
    }
    return [...map.entries()];
  }, [apps, search]);

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <button className="icon-btn" title="Sembunyikan sidebar" onClick={onToggleSidebar}>
          ☰
        </button>
      </div>

      <div className="sidebar-actions">
        <button className="ghost" onClick={onUnbind}>
          Lepas Perangkat
        </button>
        <button className="ghost" onClick={onLogout}>
          Ganti Lisensi
        </button>
      </div>

      <div className="sidebar-head">
        <input
          placeholder="Cari tool…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="add" title="Tambah tool" onClick={onAdd}>
          +
        </button>
      </div>

      <div className="sidebar-list">
        {groups.map(([cat, list]) => (
          <div key={cat} className="group">
            <div className="group-title">{cat}</div>
            {list.map((a) => (
              <div key={a.id} className="app-item">
                <button className="app-name" onClick={() => onOpen(a)}>
                  {a.name}
                </button>
                <span className="app-actions">
                  <button className="icon" title="Edit" onClick={() => onEdit(a)}>
                    ✎
                  </button>
                  <button className="icon danger" title="Hapus" onClick={() => onDelete(a)}>
                    ✕
                  </button>
                </span>
              </div>
            ))}
          </div>
        ))}
        {groups.length === 0 && <div className="muted pad">Belum ada tool.</div>}
      </div>

      <div className="sidebar-bottom">
        <button className={`ghost proxy-btn ${proxy ? 'active' : ''}`} onClick={onOpenProxy}>
          🛡 {proxy ? 'Proxy Aktif' : 'Proxy Off'}
        </button>
      </div>
    </aside>
  );
}
