import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { api, getToken, setToken } from './services/api.js';
import AppHeader from './layouts/AppHeader.jsx';
import { AuthGate, ChangePasswordPage } from './pages/AuthPages.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import DepartmentDashboard from './pages/DepartmentDashboard.jsx';
import ReviewerDashboard from './pages/ReviewerDashboard.jsx';
import { Loading, Panel, Notice } from './components/UI.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const [refreshKey, setRefreshKey] = useState(0);
  const [passwordScreen, setPasswordScreen] = useState(false);
  const [error, setError] = useState('');
  const [showBackToTop, setShowBackToTop] = useState(false);
  useEffect(() => { const update = () => setShowBackToTop(window.scrollY > 420); window.addEventListener('scroll', update, { passive: true }); return () => window.removeEventListener('scroll', update); }, []);
  const [adminSidebarCollapsed, setAdminSidebarCollapsed] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);

  // Keep the fixed administrator sidebar directly below the header's real height.
  // The header wraps to extra rows on narrow screens, so a hard-coded mobile
  // height can place the sidebar toggle underneath the sticky header.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (user?.role !== 'ADMIN' || passwordScreen) {
      root.style.removeProperty('--app-header-height');
      return undefined;
    }

    const header = document.querySelector('.app-header.app-header-admin');
    if (!header) return undefined;

    const updateHeaderHeight = () => {
      const height = Math.ceil(header.getBoundingClientRect().height);
      if (height > 0) root.style.setProperty('--app-header-height', `${height}px`);
    };

    updateHeaderHeight();
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateHeaderHeight)
      : null;
    observer?.observe(header);
    window.addEventListener('resize', updateHeaderHeight, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
      root.style.removeProperty('--app-header-height');
    };
  }, [user?.role, passwordScreen]);

  const enrichUser = useCallback(async (candidate) => {
    if (!candidate) return null;
    let departmentName = candidate.departmentName || '';
    if (candidate.departmentId) {
      try {
        const response = await api('/auth/departments');
        departmentName = response.departments?.find((d) => String(d.id) === String(candidate.departmentId))?.name || departmentName;
      } catch { /* The authenticated page can still load without the optional display label. */ }
    }
    const enriched = { ...candidate, departmentName };
    setUser(enriched);
    setPasswordScreen(Boolean(enriched.mustChangePassword));
    return enriched;
  }, []);

  useEffect(() => {
    if (!getToken()) { setChecking(false); return; }
    api('/auth/me').then((response) => enrichUser(response.user)).catch((e) => {
      setToken(''); setUser(null); setError(e.message);
    }).finally(() => setChecking(false));
  }, [enrichUser]);

  const signedIn = async (candidate) => {
    setError(''); await enrichUser(candidate); setRefreshKey((x) => x + 1);
  };
  const logout = async () => {
    try { if (getToken()) await api('/auth/logout', { method: 'POST' }); } catch { /* Local logout remains available if the API is down. */ }
    setToken(''); setUser(null); setPasswordScreen(false); setRefreshKey((x) => x + 1);
  };
  const passwordChanged = async () => {
    const response = await api('/auth/me');
    await enrichUser(response.user);
    setPasswordScreen(false); setRefreshKey((x) => x + 1);
  };
  const refresh = () => setRefreshKey((x) => x + 1);

  if (checking) return <><AppHeader /><div className="page-shell"><Panel><Loading label="Checking your secure session…" /></Panel></div></>;
  if (!user) return <><AppHeader /><AuthGate onSignedIn={signedIn} />{error && <div className="page-shell narrow"><Notice type="warning">{error}</Notice></div>}</>;
  return <>
    <AppHeader user={user} onLogout={logout} onRefresh={refresh} onChangePassword={() => setPasswordScreen(true)} adminLayout={user.role === 'ADMIN' && !passwordScreen} sidebarCollapsed={adminSidebarCollapsed} />
    {passwordScreen ? <ChangePasswordPage forced={Boolean(user.mustChangePassword)} onChanged={passwordChanged} onLogout={logout} onCancel={() => setPasswordScreen(false)} /> : <>
      {user.role === 'ADMIN' && <AdminDashboard key={refreshKey} user={user} onLogout={logout} onChangePassword={() => setPasswordScreen(true)} onRefresh={refresh} sidebarCollapsed={adminSidebarCollapsed} onSidebarCollapseChange={setAdminSidebarCollapsed} />}
      {user.role === 'DEPARTMENT' && <DepartmentDashboard key={refreshKey} user={user} onChangePassword={() => setPasswordScreen(true)} />}
      {user.role === 'REVIEWER' && <ReviewerDashboard key={refreshKey} user={user} onChangePassword={() => setPasswordScreen(true)} />}
    </>}
    {showBackToTop && <button className="back-to-top" type="button" aria-label="Back to top" title="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑ <span>Top</span></button>}
  </>;
}
