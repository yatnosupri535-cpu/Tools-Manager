import type { AppEntry } from '../../shared/types';

export interface TabInfo {
  id: string;
  app: AppEntry;
  profileId: string;
  title: string;
}

export default function TabBar({
  tabs,
  activeId,
  onFocus,
  onClose,
  onOpenExternal,
  onAddAccount,
}: {
  tabs: TabInfo[];
  activeId: string | null;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onOpenExternal: (url: string) => void;
  onAddAccount: () => void;
}) {
  if (tabs.length === 0) return null;
  const active = tabs.find((t) => t.id === activeId);

  return (
    <div className="tabbar">
      <div className="tabs">
        {tabs.map((t) => (
          <div
            key={t.id}
            className={`tab ${t.id === activeId ? 'active' : ''}`}
            onClick={() => onFocus(t.id)}
          >
            <span className="tab-title">{t.title}</span>
            <button
              className="tab-close"
              onClick={(e) => {
                e.stopPropagation();
                onClose(t.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {active?.app.kind === 'web' && (
        <div className="tab-actions">
          <button className="mini" onClick={onAddAccount}>
            + Tambah akun
          </button>
          <button className="mini" onClick={() => onOpenExternal(active.app.url!)}>
            Buka di browser
          </button>
        </div>
      )}
    </div>
  );
}
