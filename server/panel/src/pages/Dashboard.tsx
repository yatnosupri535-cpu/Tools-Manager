export default function Dashboard({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="dashboard">
      <header>
        <h1>Panel Admin</h1>
        <button className="ghost" onClick={onLogout}>
          Keluar
        </button>
      </header>
      <main>
        <p>Tabel lisensi diisi di tahap berikutnya.</p>
      </main>
    </div>
  );
}
