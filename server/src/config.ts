import 'dotenv/config';

export const OFFLINE_TOLERANCE_MS = 15 * 60 * 1000;

export interface Config {
  port: number;
  databaseUrl: string;
  adminUsername: string;
  adminPassword: string;
  jwtSecret: string;
  privateKey: string;
  kid: string;
  publicOrigin: string;
}

export function getConfig(): Config {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: process.env.DATABASE_URL ?? '',
    adminUsername: process.env.ADMIN_USERNAME ?? 'admin',
    adminPassword: process.env.ADMIN_PASSWORD ?? '',
    jwtSecret: process.env.JWT_SECRET ?? '',
    privateKey: process.env.ED25519_PRIVATE_KEY ?? '',
    kid: process.env.ED25519_KID ?? 'default',
    publicOrigin: process.env.PUBLIC_ORIGIN ?? 'http://localhost:3000',
  };
}
