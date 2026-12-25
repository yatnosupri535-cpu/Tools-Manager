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

export interface AppEntry {
  id: string;
  name: string;
  kind: 'web' | 'desktop';
  url?: string;
  exePath?: string;
  icon?: string;
  category?: string;
  profiles?: string[];
}

export interface LicenseState {
  ok: boolean;
  reason: string;
}
