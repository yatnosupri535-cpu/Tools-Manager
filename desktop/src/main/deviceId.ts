import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { SALT } from '../shared/config.js';

function machineGuid(): string {
  try {
    const out = execSync(
      'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
      { encoding: 'utf8', windowsHide: true },
    );
    const m = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/);
    if (m) return m[1];
  } catch {
    // abaikan, pakai fallback
  }
  return process.env.COMPUTERNAME ?? 'unknown-device';
}

export function getDeviceId(): string {
  return createHash('sha256').update(machineGuid() + SALT).digest('hex');
}
