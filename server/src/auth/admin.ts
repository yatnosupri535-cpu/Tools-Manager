import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { getSql } from '../db.js';
import { getConfig } from '../config.js';

export function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

function secret(): Uint8Array {
  return new TextEncoder().encode(getConfig().jwtSecret);
}

export async function signAdminToken(id: string): Promise<string> {
  return new SignJWT({ sub: id })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret());
}

export async function verifyAdminToken(token: string): Promise<{ id: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return { id: payload.sub as string };
  } catch {
    return null;
  }
}

export async function ensureSeedAdmin(): Promise<void> {
  const { adminUsername, adminPassword } = getConfig();
  const sql = getSql();
  const existing = await sql`SELECT id FROM admins LIMIT 1`;
  if (existing.length === 0) {
    const hash = await hashPassword(adminPassword);
    await sql`INSERT INTO admins (username, password_hash) VALUES (${adminUsername}, ${hash})`;
  }
}
