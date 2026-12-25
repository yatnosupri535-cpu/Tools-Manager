import { spawn } from 'node:child_process';

export function launchDesktopApp(exePath: string): void {
  const child = spawn(exePath, { detached: true, stdio: 'ignore' });
  child.unref();
}
