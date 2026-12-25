import { buildApp } from './app.js';
import { getConfig } from './config.js';
import { ensureSeedAdmin } from './auth/admin.js';

const config = getConfig();
const app = await buildApp({ logger: true });

if (!config.privateKey) {
  app.log.warn('ED25519_PRIVATE_KEY tidak diset — endpoint aktivasi akan gagal menandatangani.');
}

await ensureSeedAdmin();

await app.listen({ port: config.port, host: '0.0.0.0' });
