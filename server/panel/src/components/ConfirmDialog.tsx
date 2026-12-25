import type { ReactNode } from 'react';

export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">
          <button className="ghost" onClick={onCancel} disabled={busy}>
            Batal
          </button>
          <button className={danger ? 'danger' : ''} onClick={onConfirm} disabled={busy}>
            {confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
