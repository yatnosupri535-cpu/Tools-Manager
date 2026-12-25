import { generateKeyPairSync, sign, verify } from 'node:crypto';

export type SignedStatus = {
  key: string;
  status: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch';
  deviceBound: boolean;
  expiresAt: string | null;
  issuedAt: string;
  notAfter: string;
  signature: string;
  kid: string;
};

export function generateKeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

function canonical(payload: Record<string, unknown>): Buffer {
  const sorted = Object.fromEntries(
    Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)),
  );
  return Buffer.from(JSON.stringify(sorted), 'utf8');
}

export function signStatus(
  payload: Omit<SignedStatus, 'signature' | 'kid'>,
  privateKeyPem: string,
  kid: string,
): SignedStatus {
  const signature = sign(null, canonical(payload), privateKeyPem).toString('base64');
  return { ...payload, signature, kid };
}

export function verifyStatus(
  s: SignedStatus,
  publicKeys: Record<string, string>,
  now: Date,
): boolean {
  const publicKeyPem = publicKeys[s.kid];
  if (!publicKeyPem) return false;
  const { signature, kid: _kid, ...payload } = s;
  const ok = verify(null, canonical(payload), publicKeyPem, Buffer.from(signature, 'base64'));
  if (!ok) return false;
  return now.getTime() <= new Date(s.notAfter).getTime();
}
