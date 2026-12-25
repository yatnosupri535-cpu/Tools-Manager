import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');

console.log('=== PUBLIC KEY (taruh di desktop/src/shared/config.ts -> PUBLIC_KEYS.default) ===');
console.log(publicKey.export({ type: 'spki', format: 'pem' }).toString());
console.log('\n=== PRIVATE KEY (taruh di env ED25519_PRIVATE_KEY) ===');
console.log('BACKUP WAJIB: kalau ini hilang, semua lisensi yang sudah terbit mati.');
console.log(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
