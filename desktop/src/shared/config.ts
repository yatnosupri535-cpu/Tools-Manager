// GANTI SERVER_URL dengan URL server yang sudah dideploy (HTTPS).
export const SERVER_URL = 'http://localhost:3000';

// GANTI public key ini dengan output `node scripts/generate-keys.mjs` (bagian PUBLIC KEY).
// Public key BUKAN rahasia — boleh disimpan di .exe.
export const PUBLIC_KEYS: Record<string, string> = {
  default: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAvoOqmjYDcuEaApcBpDf3KX37TCgzL/vWjerozl/TmI0=
-----END PUBLIC KEY-----`,
};

export const SALT = 'tools-manager-v1';
export const CHECK_INTERVAL_MS = 5 * 60 * 1000;
export const OFFLINE_TOLERANCE_MS = 15 * 60 * 1000;
