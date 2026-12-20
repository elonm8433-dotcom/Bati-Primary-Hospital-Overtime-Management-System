import React, { useEffect, useState } from 'react';
import { api, setToken } from '../services/api.js';
import { Button, Field, Notice, Panel, Loading } from '../components/UI.jsx';

export function AuthGate({ onSignedIn }) {
  const [mode, setMode] = useState('loading');
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({ username: '', password: '', departmentId: '' });
  const [setup, setSetup] = useState({ username: '', password: '', bootstrapKey: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api('/auth/setup-status'), api('/auth/departments')]).then(([status, deps]) => {
      setDepartments(deps.departments || []);
      setMode(status.needsSetup ? 'setup' : 'login');
    }).catch((e) => { setError(e.message); setMode('error'); });
  }, []);

  const signIn = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await api('/auth/login', { method: 'POST', body: form });
      setToken(result.token);
      await onSignedIn(result.user);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const createAdmin = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await api('/auth/setup', { method: 'POST', body: setup });
      setMode('login'); setForm((old) => ({ ...old, username: setup.username, password: '' }));
      setError(result.message || 'Administrator created. Sign in now.');
      setSetup({ username: '', password: '', bootstrapKey: '' });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (mode === 'loading') return <div className="page-shell narrow"><Panel><Loading label="Loading system setup…" /></Panel></div>;
  if (mode === 'error') return <div className="page-shell narrow"><Panel title="System connection"><Notice type="error">{error}</Notice><p className="help-text">Confirm the API server is running and the MongoDB connection is configured.</p></Panel></div>;

  return <div className="page-shell narrow">
    {mode === 'setup' ? <Panel title="First administrator setup">
      <p className="auth-note">The first administrator is created once using the bootstrap key configured in <code>server/.env</code>. The key is not stored as a user password.</p>
      <form onSubmit={createAdmin}>
        <Field label="Administrator username"><input required value={setup.username} onChange={(e) => setSetup({ ...setup, username: e.target.value })} /></Field>
        <Field label="Password (letters and numbers only)"><input required type="password" value={setup.password} onChange={(e) => setSetup({ ...setup, password: e.target.value })} /></Field>
        <Field label="One-time bootstrap key"><input required type="password" value={setup.bootstrapKey} onChange={(e) => setSetup({ ...setup, bootstrapKey: e.target.value })} /></Field>
        {error && <Notice type="error">{error}</Notice>}
        <Button disabled={busy}>{busy ? 'Creating…' : 'Create administrator'}</Button>
      </form>
    </Panel> : <Panel title="Sign in / ግባ">
      <form onSubmit={signIn}>
        <Field label="Username / የተጠቃሚ ስም"><input autoComplete="username" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
        <Field label="Password / የይለፍ ቃል"><input autoComplete="current-password" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Field label="Department / የሥራ ክፍል" hint="Administrators and reviewers may leave this blank. Department users must select their assigned department.">
          <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
            <option value="">Select department</option>
            {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </Field>
        {error && <Notice type={error.includes('created') ? 'success' : 'error'}>{error}</Notice>}
        <Button disabled={busy}>{busy ? 'Signing in…' : 'Login / ግባ'}</Button>
      </form>
    </Panel>}
    <div className="footer">Bati Primary Hospital · Secure Overtime Management</div>
  </div>;
}

export function ChangePasswordPage({ onChanged, onLogout, onCancel, forced = false }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: form });
      await onChanged();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return <div className="page-shell narrow"><Panel title="Change password">
    {forced && <Notice type="warning">Your administrator issued a temporary password. Change it before continuing.</Notice>}
    <form onSubmit={submit}>
      <Field label="Current password"><input type="password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
      <Field label="New password (letters and numbers only)"><input type="password" required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /></Field>
      <Field label="Confirm new password"><input type="password" required value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></Field>
      {error && <Notice type="error">{error}</Notice>}
      <div className="button-row"><Button disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button>{!forced && <><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="button" variant="secondary" onClick={onLogout}>Logout</Button></>}</div>
    </form>
  </Panel></div>;
}
