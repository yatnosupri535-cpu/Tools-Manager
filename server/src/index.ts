import { buildApp } from './app.js';
import { getConfig } from './config.js';
import { ensureSeedAdmin } from './auth/admin.js';

const config = getConfig();

// Fail fast: env rahasia wajib terisi. JWT_SECRET kosong = token admin bisa dipalsukan;
// ADMIN_PASSWORD kosong = admin tanpa password; private key kosong = semua aktivasi 500.
const missing: string[] = [];
if (!config.databaseUrl) missing.push('DATABASE_URL');
if (!config.jwtSecret) missing.push('JWT_SECRET');
if (!config.adminPassword) missing.push('ADMIN_PASSWORD');
if (!config.privateKey) missing.push('ED25519_PRIVATE_KEY');
if (missing.length) {
  throw new Error('Env wajib belum diset: ' + missing.join(', ') + ' (lihat .env.example)');
}

const app = await buildApp({ logger: true });

await ensureSeedAdmin();

await app.listen({ port: config.port, host: '0.0.0.0' });
