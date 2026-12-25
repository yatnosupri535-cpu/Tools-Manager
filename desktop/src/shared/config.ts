// GANTI SERVER_URL dengan URL server yang sudah dideploy (HTTPS).
export const SERVER_URL = 'https://tools-manager-production.up.railway.app';

// GANTI public key ini dengan output `node scripts/generate-keys.mjs` (bagian PUBLIC KEY).
// Public key BUKAN rahasia — boleh disimpan di .exe.
export const PUBLIC_KEYS: Record<string, string> = {
  default: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAPzbj2vdved0hLVFtGAXsyiDRC/cIhM4Qij2fWt1b3WQ=
-----END PUBLIC KEY-----`,
};

export const SALT = 'tools-manager-v1';
// Cek lisensi tiap 10 detik — supaya hapus/reset/cabut di panel langsung
// ke-logout di app member (near-real-time), tanpa perlu tutup-buka app.
export const CHECK_INTERVAL_MS = 10 * 1000;
export const OFFLINE_TOLERANCE_MS = 15 * 60 * 1000;
