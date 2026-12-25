import { randomBytes } from 'node:crypto';

export type LicenseStatus = 'unused' | 'active' | 'expired' | 'revoked';

// base32 tanpa karakter ambigu (0/O, 1/L/I).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const KEY_PATTERN = /^TM-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/;

export function generateKey(): string {
  const bytes = randomBytes(15);
  let s = '';
  for (let i = 0; i < 15; i++) {
    s += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `TM-${s.slice(0, 5)}-${s.slice(5, 10)}-${s.slice(10, 15)}`;
}

export function isValidKey(key: string): boolean {
  return KEY_PATTERN.test(key) && !/[01LOI]/.test(key);
}

export function isValidDuration(days: number): boolean {
  return Number.isInteger(days) && days >= 1 && days <= 30;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function computeExpiry(activatedAt: Date, durationDays: number): Date {
  return addDays(activatedAt, durationDays);
}

export function effectiveStatus(
  status: LicenseStatus,
  expiresAt: Date | null,
  now: Date,
): LicenseStatus {
  if (status === 'active' && expiresAt !== null && expiresAt.getTime() < now.getTime()) {
    return 'expired';
  }
  return status;
}

export function extendExpiry(
  expiresAt: Date | null,
  days: number,
  now: Date,
): Date {
  if (expiresAt !== null && expiresAt.getTime() > now.getTime()) {
    return addDays(expiresAt, days);
  }
  return addDays(now, days);
}
