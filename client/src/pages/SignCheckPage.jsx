import React, { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { Button, DataTable, Field, Notice, Panel, StatusPill, Loading } from '../components/UI.jsx';
import { PeriodFields } from '../components/PeriodFields.jsx';
import { OvertimeFields, emptyInputs } from '../components/OvertimeFields.jsx';
import { gregorianToEthiopian } from '../../../shared/calculations/ethiopianCalendar.js';

const today = () => gregorianToEthiopian(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
const money = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export function SignCheckPage({ departments = [], isAdmin = false }) {
  const et = today();
  const [period, setPeriod] = useState({ year: et.year, month: et.month });
  const [departmentId, setDepartmentId] = useState(''); const [employeeId, setEmployeeId] = useState('');
  const [context, setContext] = useState(null); const [inputs, setInputs] = useState(emptyInputs());
  const [result, setResult] = useState(null); const [notification, setNotification] = useState('');
  const [message, setMessage] = useState(''); const [loading, setLoading] = useState(false); const [busy, setBusy] = useState(false);

  const loadDepartment = async (keepEmployee = true) => {
    if (!departmentId) { setContext(null); setEmployeeId(''); return; }
    setLoading(true); setMessage(''); setResult(null);
    const preferred = keepEmployee ? employeeId : '';
    try {
      const query = new URLSearchParams({ year: period.year, month: period.month, departmentId });
      const response = await api(`/sign-check/context?${query}`);
      setContext(response.data);
      if (preferred && response.data.employees.some((e) => String(e.id) === preferred)) {
        await loadEmployee(preferred);
      } else { setEmployeeId(''); setInputs(emptyInputs()); }
    } catch (e) { setContext(null); setMessage(e.message); }
    finally { setLoading(false); }
  };

  const loadEmployee = async (id) => {
    if (!id || !departmentId) return;
    setLoading(true); setMessage(''); setResult(null);
    try {
      const query = new URLSearchParams({ year: period.year, month: period.month, departmentId, employeeId: id });
      const response = await api(`/sign-check/context?${query}`);
      // The selected period returned by the server is authoritative; never reuse a stale month context.
      if (Number(response.data.selectedPeriod.year) !== period.year || Number(response.data.selectedPeriod.month) !== period.month) throw new Error('The selected Ethiopian period changed. Reload the Sign Check page.');
      setContext(response.data);
      setEmployeeId(id);
      setInputs(response.data.signed || emptyInputs());
      setNotification(response.data.record?.adminNotification || '');
    } catch (e) { setMessage(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (departmentId) loadDepartment(false); }, [departmentId, period.year, period.month]);

  const compare = async () => {
    if (!departmentId || !employeeId) { setMessage('Select a department and employee.'); return; }
    setBusy(true); setMessage('');
    try {
      const response = await api('/sign-check/compare', { method: 'POST', body: { ...period, departmentId, employeeId, inputs } });
      setResult(response.data);
      if (response.data.match) setMessage(`MATCH — All signed monthly category totals match Ethiopian ${period.year}/${period.month}.`);
      else if (response.data.recordStatus === 'NO_RECORD') setMessage(`NO SYSTEM RECORD — No overtime record exists for Ethiopian ${period.year}/${period.month}.`);
      else setMessage(`MISMATCH — ${response.data.differences.length} overtime category difference(s) found for Ethiopian ${period.year}/${period.month}.`);
      await loadEmployee(employeeId);
      setResult(response.data);
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };

  const createDefaultMessage = () => {
    if (!result || !context?.employee) return;
    const lines = result.differences.map((x) => `${x.label}: system ${money(x.entered)}, signed ${money(x.signed)} (diff ${money(Math.abs(x.diff))})`);
    setNotification(`Correction required for ${context.employee.name} — Ethiopian ${period.year}/${period.month}. ${lines.join('; ')}. Please correct the entered day counts or verify and update the signed paper record before resubmitting.`);
  };

  const sendNotification = async () => {
    try {
      await api('/sign-check/notification', { method: 'POST', body: { ...period, departmentId, employeeId, message: notification } });
      setMessage('Correction notification saved for the selected department user.');
      await loadEmployee(employeeId);
    } catch (e) { setMessage(e.message); }
  };

  const updateInput = (key, value) => setInputs((prev) => ({ ...prev, [key]: value }));
  const signedVsSystem = result?.differences || [];
  const record = context?.record;
  return <Panel title="Paper signature vs system entry check">
    <p className="help-text">Choose the department, Ethiopian year/month and employee. Enter the day counts shown on the signed paper form. The system compares the exact selected employee/month record. Monthly totals do not store exact calendar dates.</p>
    <PeriodFields year={period.year} month={period.month} onYear={(year) => setPeriod({ ...period, year })} onMonth={(month) => setPeriod({ ...period, month })} />
    <div className="form-grid">
      <Field label="Department"><select value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setEmployeeId(''); setContext(null); }}><option value="">Select department</option>{departments.map((d) => <option key={d._id || d.id} value={d._id || d.id}>{d.name || d.DepartmentName}</option>)}</select></Field>
      <Field label="Employee"><select value={employeeId} onChange={(e) => loadEmployee(e.target.value)} disabled={!context?.employees?.length}><option value="">Select employee</option>{context?.employees?.map((e) => <option value={e.id} key={e.id}>{e.name}</option>)}</select></Field>
    </div>
    {loading && <Loading label="Loading the selected Ethiopian month…" />}
    {context && employeeId && <>
      <div className="record-details">
        <div><small>Selected Ethiopian period</small><b>{context.selectedPeriod.year}/{context.selectedPeriod.month}</b></div>
        <div><small>Department / employee</small><b>{context.department.name} · {context.employee?.name}</b></div>
        <div><small>System record</small><b>{record ? <StatusPill status={record.status} /> : 'No record'}</b></div>
      </div>
      {record && <p className="help-text">Submitted by {record.createdByUsername || 'unknown'} · Last updated {record.updatedAt ? new Date(record.updatedAt).toLocaleString() : '—'}</p>}
      <h3 className="section-heading">Signed paper form — enter signed day counts</h3>
      <OvertimeFields inputs={inputs} onChange={updateInput} salary={context.employee?.salary || 0} workMode={context.department.workMode} amharic />
      <Button disabled={busy} onClick={compare}>{busy ? 'Comparing…' : 'Compare signature with system'}</Button>
    </>}
    {message && <Notice type={result?.match ? 'success' : result?.recordStatus === 'NO_RECORD' ? 'warning' : 'info'}>{message}</Notice>}
    {result && <div className={`sign-check-result ${result.match ? 'matched' : 'mismatched'}`}><strong>{result.recordStatus === 'NO_RECORD' ? 'NO SYSTEM RECORD' : result.match ? 'MATCHED' : 'MISMATCHED'}</strong><span>{result.recordStatus === 'NO_RECORD' ? 'There is no overtime record for this employee and month.' : result.match ? 'The signed paper values match the system values.' : `${result.differences.length} difference(s) found between signed paper and system entry.`}</span></div>}
    {result && !result.match && result.recordStatus !== 'NO_RECORD' && <>
      <DataTable columns={[
        { key: 'label', label: 'Overtime category' }, { key: 'signed', label: 'Signed days' },
        { key: 'entered', label: 'System days' }, { key: 'difference', label: 'Difference', render: (r) => money(Math.abs(r.diff)) },
        { key: 'problem', label: 'Problem', render: (r) => r.diff > 0 ? 'System entered more' : 'Paper signed more' },
        { key: 'summary', label: 'Summary', render: (r) => r.diff > 0 ? `System has ${money(r.diff)} more day(s).` : `Paper has ${money(-r.diff)} more day(s).` }
      ]} rows={signedVsSystem} />
      {isAdmin && record?.status !== 'APPROVED' && <div className="panel-subsection">
        <h3 className="section-heading">Administrator correction notification</h3>
        <p className="help-text">The suggested message is based on the mismatched categories. Edit it before sending. Re-sending updates the existing notification.</p>
        <Field label="Correction message"><textarea rows="3" value={notification} onChange={(e) => setNotification(e.target.value)} /></Field>
        <div className="button-row"><Button variant="secondary" onClick={createDefaultMessage}>Generate correction message</Button><Button onClick={sendNotification} disabled={!notification.trim()}>Send / update notification</Button></div>
      </div>}
      {isAdmin && record?.status === 'APPROVED' && <Notice type="warning">This record is approved. Correction notifications are disabled.</Notice>}
    </>}
    {result && <p className="help-text">Note: Sign Check compares monthly category totals only. It cannot identify exact dates from the stored data.</p>}
  </Panel>;
}
