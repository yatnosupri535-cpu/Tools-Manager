import { useEffect, useState } from 'react';
import LoginScreen from './screens/LoginScreen';
import Workspace from './screens/Workspace';
import LockOverlay from './screens/LockOverlay';
import type { LicenseState } from '../shared/types';

export default function App() {
  const [state, setState] = useState<LicenseState | null>(null);

  useEffect(() => {
    window.api.onLicenseState((s) => setState(s));
    window.api.requestState();
  }, []);

  if (state === null) return <div className="screen">Memuat…</div>;
  if (state.ok) return <Workspace onLogout={() => window.api.clearKey()} />;

  const firstRun = state.reason === 'Belum ada lisensi.';
  return firstRun ? <LoginScreen /> : <LockOverlay reason={state.reason} />;
}
