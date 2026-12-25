# Tools Manager

Satu aplikasi desktop (Windows 10/11) yang menampung semua tools member kelas —
web app dalam tab + launcher program desktop — dikunci lisensi (1 lisensi = 1 device).

Tiga bagian:
- `server/` — API lisensi (Node + Fastify + TypeScript) + panel admin (React).
- `desktop/` — aplikasi member (Electron + React + TypeScript).
- Database — Supabase (Postgres).

---

## 1. Prasyarat

- Node.js 20+ (disarankan 22 LTS).
- Akun [Supabase](https://supabase.com) (free tier cukup).
- Tempat deploy server Node (Railway / Fly.io / Render) — ratusan member disarankan
  tier berbayar kecil (~$5/bulan) supaya server tidak tidur.
- Windows untuk build `.exe`.

## 2. Siapkan database (Supabase)

1. Buat project baru di Supabase → dapatkan **DATABASE_URL** (Postgres connection string,
   format `postgresql://postgres:password@db.xxxx.supabase.co:5432/postgres`).
2. Jalankan migrasi (dari folder `server/`):
   ```bash
   cd server
   npm install
   cp .env.example .env
   # isi DATABASE_URL di .env
   npm run migrate
   ```

## 3. Generate kunci lisensi (Ed25519)

```bash
cd server
node scripts/generate-keys.mjs
```

Script mencetak dua hal:
- **PUBLIC KEY** → tempel ke `desktop/src/shared/config.ts` (field `PUBLIC_KEYS.default`).
  Public key bukan rahasia, aman ada di `.exe`.
- **PRIVATE KEY** → tempel ke `ED25519_PRIVATE_KEY` di `.env` (dan env var saat deploy).
  **WAJIB backup.** Kalau hilang, semua lisensi yang sudah terbit mati dan `.exe`
  yang sudah dibagikan tidak bisa dipakai.

## 4. Jalankan server (lokal, untuk tes)

```bash
cd server
# isi .env: DATABASE_URL, ADMIN_USERNAME, ADMIN_PASSWORD, JWT_SECRET (string panjang acak),
#           ED25519_PRIVATE_KEY, ED25519_KID=default, PUBLIC_ORIGIN
npm run dev
```

Panel admin dibuka di `http://localhost:3000` (login pakai `ADMIN_USERNAME`/`ADMIN_PASSWORD`).
Pertama kali start, akun admin otomatis dibuat dari env.

## 5. Deploy server

- Push repo ke PaaS (Railway/Fly) atau VPS. Set env var yang sama seperti `.env`.
- Build panel: `cd server/panel && npm run build` (atau tambahkan langkah build di PaaS)
  — hasilnya `server/panel/dist`, diserve oleh server.
- Set `NODE_ENV=production` supaya cookie admin `secure`.
- Aktifkan **keep-alive** (ping berkala) supaya server tidak tidur (penting untuk
  cek lisensi tiap 10 detik — hapus/reset/cabut langsung ke-logout di app member).
- `PUBLIC_ORIGIN` = URL panel (untuk referensi CORS/origin).

## 6. Konfigurasi aplikasi desktop

Edit `desktop/src/shared/config.ts`:
- `SERVER_URL` = URL server yang sudah dideploy (https://…).
- `PUBLIC_KEYS.default` = public key dari langkah 3.

## 7. Build installer `.exe`

```bash
cd desktop
npm install
# Catatan: jika npm 11 memblokir postinstall electron, jalankan:
#   npm install-scripts approve electron
# lalu: node node_modules/electron/install.js
npm run dist
```

Installer ada di `desktop/release/ToolsManager-Setup-1.0.0.exe`.

## 8. Alur lisensi

1. Buka panel admin → **Generate** (satuan/massal, masa aktif 1–30 hari).
2. Bagikan key ke member.
3. Member buka Tools Manager → masukkan key → aktif di device pertama.
4. Key dipakai di device lain → ditolak.
5. **Reset device** (device lama rusak/hilang) → device baru bisa pakai sisa masa aktif.
6. **Cabut** untuk mematikan lisensi; **Aktifkan** untuk hidupkan lagi (sisa waktu tetap).
7. **Perpanjang** untuk menambah hari (1–30) di atas sisa, atau menghidupkan yang kedaluwarsa.

## 9. Menjalankan tes

```bash
cd server && npm test       # unit test logika lisensi + rute
cd desktop && npm test      # unit test verifikasi signature
cd server/panel && npm run build
```
