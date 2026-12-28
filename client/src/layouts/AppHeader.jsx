
import React, { useEffect, useState } from 'react';
import { Button } from '../components/UI.jsx';
import { api } from '../services/api.js';

const labels = { employee: 'Employee', department: 'Department', overtime: 'Overtime record', report: 'Report', user: 'User account', holiday: 'Holiday' };

export default function AppHeader({ user, onLogout, onRefresh, onChangePassword, adminLayout = false, sidebarCollapsed = false }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searched, setSearched] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('bati_theme') || 'light'; } catch { return 'light'; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('bati_theme', theme); } catch { /* Theme still applies for this session. */ }
  }, [theme]);

  const runSearch = async (event) => {
    event?.preventDefault();
    const value = query.trim();
    if (value.length < 2) { setSearchError('Enter at least two characters.'); setResults([]); setSearched(false); return; }
    setSearching(true); setSearchError(''); setSearched(true);
    try {
      const response = await api(`/search?q=${encodeURIComponent(value)}`);
      setResults(response.results || []);
    } catch (error) { setSearchError(error.message); setResults([]); }
    finally { setSearching(false); }
  };
  const openResult = (result) => {
    window.dispatchEvent(new CustomEvent('bati:navigate', { detail: { destination: result.destination, result } }));
    setQuery(''); setResults([]); setSearched(false); setSearchError('');
  };

  return <header className={`app-header ${adminLayout ? 'app-header-admin' : ''} ${adminLayout && sidebarCollapsed ? 'app-header-admin-collapsed' : ''}`}>
    <div className="brand"><h1>Bati Hospital Overtime Management System</h1><small>የባቲ መጀመሪያ ደረጃ ሆስፒታል · Overtime Payment Management</small></div>
    {user && <div className="header-user">
      <form className="global-search" onSubmit={runSearch} role="search">
        <input aria-label="Search employees, departments and overtime" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search employees, departments…" />
        <button type="submit" disabled={searching}>{searching ? 'Searching…' : 'Search'}</button>
        {(searched || searchError) && <div className="global-search-results">
          {searchError && <p className="search-error">{searchError}</p>}
          {searching && <p>Searching authorized records…</p>}
          {!searching && !searchError && !results.length && <p>No matching results. Try a name or identifier.</p>}
          {results.map((result) => <button type="button" className="global-search-result" key={`${result.type}-${result.id}`} onClick={() => openResult(result)}>
            <span><b>{result.title}</b><small>{result.subtitle}</small></span><em>{labels[result.type] || result.type}</em>
          </button>)}
          <button type="button" className="search-dismiss" onClick={() => { setSearched(false); setSearchError(''); }}>Close</button>
        </div>}
      </form>
      <span>{user.username} · {user.role}{user.departmentName ? ` · ${user.departmentName}` : ''}</span>
      <Button variant="secondary" onClick={() => setTheme((old) => old === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</Button>
      {user.role !== 'ADMIN' && <Button variant="secondary" onClick={onChangePassword}>Change password</Button>}
      <Button variant="secondary" onClick={onRefresh}>Refresh</Button>
      {user.role !== 'ADMIN' && <Button variant="secondary" onClick={onLogout}>Logout / ውጣ</Button>}
    </div>}
  </header>;
}
