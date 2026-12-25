import { getSql } from '../db.js';
import { getConfig, OFFLINE_TOLERANCE_MS } from '../config.js';
import { signStatus, type SignedStatus } from '../lib/sign.js';
import { computeExpiry, effectiveStatus, type LicenseStatus } from '../domain/license.js';

export type ActivationDecision =
  | { outcome: 'bind'; activatedAt: Date; expiresAt: Date }
  | { outcome: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch' };

export type CheckDecision = {
  outcome: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch';
};

interface LicenseLike {
  status: LicenseStatus;
  deviceHash: string | null;
  expiresAt: Date | null;
}

export function decideActivation(
  lic: LicenseLike & { durationDays: number },
  deviceHash: string,
  now: Date,
): ActivationDecision {
  if (lic.status === 'revoked') return { outcome: 'revoked' };
  if (lic.status === 'unused') {
    return { outcome: 'bind', activatedAt: now, expiresAt: computeExpiry(now, lic.durationDays) };
  }
  if (effectiveStatus(lic.status, lic.expiresAt, now) === 'expired') return { outcome: 'expired' };
  if (lic.deviceHash === deviceHash) return { outcome: 'ok' };
  if (lic.deviceHash === null) {
    // device di-reset: bind ulang, sisa waktu tetap (expires_at tidak di-reset).
    // Guard defensif: kalau state korup (expires_at NULL), fallback ke durasi.
    const expiresAt = lic.expiresAt ?? computeExpiry(now, lic.durationDays);
    return { outcome: 'bind', activatedAt: now, expiresAt };
  }
  return { outcome: 'device_mismatch' };
}

export function decideCheck(
  lic: LicenseLike,
  deviceHash: string,
  now: Date,
): CheckDecision {
  if (lic.status === 'revoked') return { outcome: 'revoked' };
  if (lic.status === 'unused') return { outcome: 'invalid' };
  if (effectiveStatus(lic.status, lic.expiresAt, now) === 'expired') return { outcome: 'expired' };
  if (lic.deviceHash === deviceHash) return { outcome: 'ok' };
  return { outcome: 'device_mismatch' };
}

type Payload = Omit<SignedStatus, 'signature' | 'kid' | 'issuedAt' | 'notAfter'>;

function signed(now: Date, payload: Payload): SignedStatus {
  const { privateKey, kid } = getConfig();
  const issuedAt = now.toISOString();
  const notAfter = new Date(now.getTime() + OFFLINE_TOLERANCE_MS).toISOString();
  return signStatus({ ...payload, issuedAt, notAfter }, privateKey, kid);
}

export async function activate(input: {
  licenseKey: string;
  deviceHash: string;
}): Promise<SignedStatus> {
  const now = new Date();
  const sql = getSql();
  const rows = await sql`
    SELECT id, status, device_hash, expires_at, duration_days
    FROM licenses WHERE key = ${input.licenseKey}
  `;
  const lic = rows[0];
  if (!lic) {
    return signed(now, { key: input.licenseKey, status: 'invalid', deviceBound: false, expiresAt: null });
  }

  const d = decideActivation(
    { status: lic.status, deviceHash: lic.device_hash, expiresAt: lic.expires_at, durationDays: lic.duration_days },
    input.deviceHash,
    now,
  );

  if (d.outcome === 'ok') {
    return signed(now, {
      key: input.licenseKey,
      status: 'ok',
      deviceBound: true,
      expiresAt: lic.expires_at.toISOString(),
    });
  }

  if (d.outcome !== 'bind') {
    return signed(now, { key: input.licenseKey, status: d.outcome, deviceBound: false, expiresAt: null });
  }

  // Bind atomik: UPDATE kondisional menjamin tepat satu device menang saat
  // dua device mengaktifkan key yang sama secara bersamaan.
  const bound = await sql.begin(async (tx) => {
    const updated = await tx`
      UPDATE licenses
      SET device_hash = ${input.deviceHash},
          status = 'active',
          activated_at = ${d.activatedAt},
          expires_at = ${d.expiresAt},
          updated_at = now()
      WHERE id = ${lic.id}
        AND (device_hash IS NULL OR device_hash = ${input.deviceHash})
      RETURNING expires_at
    `;
    if (updated.length === 0) return false;
    await tx`
      INSERT INTO device_bindings (license_id, device_hash) VALUES (${lic.id}, ${input.deviceHash})
    `;
    return true;
  });

  if (!bound) {
    return signed(now, { key: input.licenseKey, status: 'device_mismatch', deviceBound: false, expiresAt: null });
  }
  return signed(now, {
    key: input.licenseKey,
    status: 'ok',
    deviceBound: true,
    expiresAt: d.expiresAt.toISOString(),
  });
}

export async function check(input: {
  licenseKey: string;
  deviceHash: string;
}): Promise<SignedStatus> {
  const now = new Date();
  const sql = getSql();
  const rows = await sql`
    SELECT status, device_hash, expires_at FROM licenses WHERE key = ${input.licenseKey}
  `;
  const lic = rows[0];
  if (!lic) {
    return signed(now, { key: input.licenseKey, status: 'invalid', deviceBound: false, expiresAt: null });
  }

  const d = decideCheck(
    { status: lic.status, deviceHash: lic.device_hash, expiresAt: lic.expires_at },
    input.deviceHash,
    now,
  );

  if (d.outcome === 'ok') {
    return signed(now, {
      key: input.licenseKey,
      status: 'ok',
      deviceBound: true,
      expiresAt: lic.expires_at.toISOString(),
    });
  }
  return signed(now, { key: input.licenseKey, status: d.outcome, deviceBound: false, expiresAt: null });
}

export async function unbind(input: {
  licenseKey: string;
  deviceHash: string;
}): Promise<SignedStatus> {
  const now = new Date();
  const sql = getSql();
  const rows = await sql`
    SELECT id, device_hash, expires_at FROM licenses WHERE key = ${input.licenseKey}
  `;
  const lic = rows[0];
  if (!lic) {
    return signed(now, { key: input.licenseKey, status: 'invalid', deviceBound: false, expiresAt: null });
  }
  if (lic.device_hash !== input.deviceHash) {
    return signed(now, { key: input.licenseKey, status: 'device_mismatch', deviceBound: false, expiresAt: null });
  }
  await sql.begin(async (tx) => {
    await tx`UPDATE device_bindings SET unbound_at = now() WHERE license_id = ${lic.id} AND unbound_at IS NULL`;
    await tx`UPDATE licenses SET device_hash = NULL, updated_at = now() WHERE id = ${lic.id}`;
  });
  // sisa masa aktif tidak di-reset (expires_at tetap)
  return signed(now, {
    key: input.licenseKey,
    status: 'ok',
    deviceBound: false,
    expiresAt: lic.expires_at ? lic.expires_at.toISOString() : null,
  });
}
