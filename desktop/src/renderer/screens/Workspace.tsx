export default function Workspace({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="workspace">
      <header>
        <span className="brand">Tools Manager</span>
        <button className="ghost" onClick={onLogout}>
          Ganti lisensi
        </button>
      </header>
      <main>
        <p className="muted">Daftar tools diisi di tahap berikutnya.</p>
      </main>
    </div>
  );
}
