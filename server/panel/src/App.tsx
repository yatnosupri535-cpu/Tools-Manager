import { useEffect, useState } from 'react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { api } from './api';

export default function App() {
  const [state, setState] = useState<'loading' | 'loggedIn' | 'loggedOut'>('loading');

  useEffect(() => {
    api
      .me()
      .then(() => setState('loggedIn'))
      .catch(() => setState('loggedOut'));
  }, []);

  async function logout() {
    await api.logout().catch(() => {});
    setState('loggedOut');
  }

  if (state === 'loading') return <div className="center">Memuat…</div>;
  if (state === 'loggedOut') return <Login onLoggedIn={() => setState('loggedIn')} />;
  return <Dashboard onLogout={logout} />;
}
