import { useEffect, useState } from 'react';
import LoginScreen from './screens/LoginScreen';
import Workspace from './screens/Workspace';
import LockOverlay from './screens/LockOverlay';
import UpdateBanner from './components/UpdateBanner';
import type { LicenseState } from '../shared/types';

export default function App() {
  const [state, setState] = useState<LicenseState | null>(null);
  const [update, setUpdate] = useState<{ status: string; version?: string }>({ status: 'none' });

  useEffect(() => {
    window.api.onLicenseState((s) => setState(s));
    window.api.onUpdateStatus((s) => setUpdate(s));
    window.api.requestUpdateStatus().then(setUpdate);
    window.api.requestState();
  }, []);

  let screen;
  if (state === null) screen = <div className="screen">Memuat…</div>;
  else if (state.ok) screen = <Workspace onLogout={() => window.api.clearKey()} />;
  else if (state.reason === 'Belum ada lisensi.') screen = <LoginScreen />;
  else screen = <LockOverlay reason={state.reason} />;

  return (
    <>
      {screen}
      <UpdateBanner update={update} />
    </>
  );
}
