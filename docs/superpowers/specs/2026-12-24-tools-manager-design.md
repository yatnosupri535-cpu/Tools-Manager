# Tools Manager — Desain

Tanggal: 2026-12-24
Status: disetujui (builder check selesai, keputusan final tercantum di bawah)

## Intent & why

Buat member kelas supaya gak perlu pindah-pindah aplikasi/buka banyak tab:
semua tools dalam satu aplikasi desktop. Akses dikunci lisensi biar cuma member
yang kebagian. Admin (pemilik) perlu panel buat generate & kelola lisensi.

## Goals

- Desktop .exe (Windows 10/11) = satu jendela: sidebar daftar tools + tab.
- User bisa tambah/edit/hapus/cari/kelompokkan tools (nama, ikon, kategori).
- Dua jenis tool:
  - **Web app (URL)**: dibuka di dalam app, pindah tab tidak reload, sesi login
    tersimpan, bisa beberapa akun (model "profil").
  - **Desktop app (.exe) terinstal**: diluncurkan dari Tools Manager (launcher).
- Popup login, upload, download berfungsi.
- Tombol "Buka di browser" untuk situs yang menolak browser tertanam.
- Tab idle di-"tidurkan" untuk hemat RAM.
- Akun/password/sesi hanya di perangkat (tidak dikirim ke server).
- Lisensi: key wajib di awal; masa aktif 1–30 hari (dari aktivasi pertama, waktu
  server); 1 key = 1 device; copot-pasang (sisa masa aktif tidak reset); menutup
  app tidak melepas; cek saat buka + tiap 5 menit; offline tolerance 15 menit.
- Panel admin: generate satuan/massal, tabel lisensi (status/device/tanggal/sisa
  hari), aksi salin/perpanjang/reset device/cabut-aktifkan/hapus, cari/filter/CSV.
- Semua tampilan bahasa Indonesia.

## Non-goals

- Bukan password manager / sinkronisasi akun antar device.
- Admin tidak mengelola daftar tools member (tools list lokal per device).
- Bukan sistem pembayaran — lisensi dibuat manual oleh admin.

## Anti-goals

- Tidak ada rahasia (private key, password admin, token) di dalam .exe.
- Jam komputer dimundurkan tidak boleh menambah masa aktif.
- Masa aktif di luar 1–30 hari harus ditolak.
- Lisensi tidak boleh aktif di 2 device sekaligus.

## Constraints

- Server online wajib (device binding & waktu server tidak bisa offline murni).
- Hosting: Supabase free tier (Postgres) + PaaS untuk Node server. **Skala:
  ratusan member** → rekomendasi PaaS berbayar kecil (~$5/bulan: Railway/Fly)
  atau VPS murah supaya server tidak tidur (cold start). Free tier masih bisa,
  tapi cek pertama bisa lambat saat server tidur. Belum ada VPS sendiri.
- Keamanan: HTTPS; respons ditandatangani Ed25519 (public key di exe, private key
  di server); bcrypt untuk password admin; rate limit login & aktivasi.

## Approaches (yang dipertimbangkan)

1. **Electron + React + TS** (dipilih): WebContentsView + `partition` per sesi
   (persistent), ekosistem matang, installer .exe via electron-builder. Trade-off:
   ukuran .exe besar (~100MB). Dipilih karena sesi multi-akun + web container
   paling gampang dan stabil di Electron.
2. **Tauri + React**: .exe kecil (~5MB), hemat RAM. Ditolak: manajemen sesi
   webview multi-partisi (multi-akun dengan sesi terpisah) jauh lebih sulit dan
   belum setara; popup login/upload/download lebih banyak tepian manual.
3. **Native (C#/WPF WebView2)**: performa bagus, tapi dev lebih lambat dan
   distribusi/packaging lintas kebutuhan (React UI) lebih ribet. Ditolak.

## Keputusan final

- Signature **Ed25519** (bukan HMAC) — tidak ada rahasia di exe.
- Offline tolerance pakai jam **monotonic** (uptime), bukan jam dinding.
- Device ID = `sha256(machineGuid + salt)`; salt hardcoded (bukan rahasia);
  install ulang Windows = device baru → admin pakai "reset device".
- Multi-akun = model **profil**: tiap web app punya sesi default + tombol
  "+ Tambah akun" = partition terpisah.
- DB: **Supabase** (Postgres terkelola); Node server (Fastify) pegang private key
  + logika aktivasi + rate limit + serve panel static.

### Ed25519 key lifecycle
Private key dibuat sekali via script, disimpan sebagai secret/env var di PaaS,
panduan backup wajib (hilang = semua key mati). Rotation didukung: exe bawa
daftar `kid → public key`, jadi ganti kunci tidak menge-brick build lama.

### Admin identity
Single admin. Di-seed dari env var saat deploy pertama
(`ADMIN_USERNAME`/`ADMIN_PASSWORD`, password di-hash bcrypt). Session = JWT di
httpOnly cookie + rate limit login.

### License state machine (disetujui)

Status: `unused` → `active` → (`expired` | `revoked`).

| Aksi panel | Efek |
|---|---|
| **Perpanjang N hari** (1–30) | `unused` → ubah durasi. `active` → `expires_at + N`. `expired` → hidup lagi, `expires_at = now + N`. `revoked` → harus "aktifkan" dulu |
| **Cabut** | status `revoked`, app terkunci (cek ≤5 menit) |
| **Aktifkan** (dari revoked) | balik `active`, sisa waktu tetap. Kalau sudah lewat habis → tampil expired, lanjut perpanjang |
| **Reset device** | `device_hash` dikosongkan, sisa waktu tetap. Device lama terkunci, device baru bisa pakai sisa waktu |
| **Hapus** | key dihapus permanen |

Prinsip: "copot-pasang sisa masa aktif tidak reset" berlaku konsisten di semua
aksi. Perpanjang stack di atas sisa (`expires_at`), bukan restart.

### Perilaku saat app terkunci (disetujui)
Expired / dicabut / offline > 15 menit → **lock screen penuh** di atas app.
Tab & sesi **tetap hidup di memory** (kerjaan user tidak hilang), hanya tidak
bisa dipakai sampai key valid dimasukkan lagi. Tidak auto-close.

## Arsitektur

```
Desktop .exe (Electron+React) ──HTTPS(Ed25519)──▶ Node API (Fastify)
        │                                        │  + panel admin static
        │ session/cookies per partition          │  + Ed25519 private key
        ▼                                        ▼
  userData/ (device only)                   Supabase PG
```

## Desain database

```sql
admins (id uuid pk, username text unique, password_hash text, created_at)

licenses (
  id uuid pk,
  key text unique,           -- TM-XXXXX-XXXXX-XXXXX (base32, random)
  member_name text,
  duration_days int CHECK (duration_days BETWEEN 1 AND 30),
  status text CHECK (status IN ('unused','active','expired','revoked')),
  device_hash text,          -- null sampai aktif; 1 value = 1 device
  activated_at timestamptz,
  expires_at timestamptz,    -- activated_at + duration_days
  created_at timestamptz,
  updated_at timestamptz
)

device_bindings (id, license_id ref, device_hash, bound_at, unbound_at)
```

Aturan binding ditegakkan di transaksi server.

## Yang diserahkan ke builder

- Pilihan library spesifik (Fastify vs Express, ORM vs raw SQL, electron-store vs
  SQLite untuk data lokal) — selama memenuhi constraint di atas.
- Detail UI/UX panel dan desktop (desain visual mengikuti skill frontend-design).
- Detail rate-limit (nilai ambang/window).
- Format key base32 yang persis dan panjangnya.
- Skema tabel tambahan (rate limit, admin session) bila diperlukan.
- Implementasi keep-alive/anti-sleep untuk server PaaS.
