export default function UpdateBanner({
  update,
}: {
  update: { status: string; version?: string; message?: string };
}) {
  if (update.status === 'none' || update.status === 'checking') return null;

  if (update.status === 'downloading') {
    return (
      <div className="update-banner subtle">
        Update versi {update.version} tersedia — sedang mengunduh…
      </div>
    );
  }

  if (update.status === 'ready') {
    return (
      <div className="update-banner">
        <span>Update versi {update.version} siap dipasang.</span>
        <button onClick={() => window.api.installUpdate()}>Pasang & mulai ulang</button>
      </div>
    );
  }

  if (update.status === 'error') {
    return (
      <div className="update-banner subtle">
        Update gagal: {update.message}
      </div>
    );
  }

  return null;
}
