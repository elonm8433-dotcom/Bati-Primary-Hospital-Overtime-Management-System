
import React, { useEffect, useMemo, useState } from 'react';
import { api, queryString } from '../services/api.js';
import { Panel, Field, Loading, Notice } from './UI.jsx';
import { ETHIOPIAN_MONTHS } from '../../../shared/constants/overtime.js';
import { gregorianToEthiopian } from '../../../shared/calculations/ethiopianCalendar.js';

const currentPeriod = () => gregorianToEthiopian(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
const keyOf = (year, month) => Number(year) * 13 + Number(month);
const periodOf = (key) => ({ year: Math.floor((key - 1) / 13), month: ((key - 1) % 13) + 1 });
const money = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 1 });

function Bars({ items, labelKey, valueKey, emptyText = 'No records are available for this selection.' }) {
  const max = Math.max(1, ...items.map((x) => Number(x[valueKey] || 0)));
  if (!items.length) return <div className="empty-state">{emptyText}</div>;
  return <div className="analytics-bars">{items.map((item, index) => <div className="analytics-bar-row" key={`${item[labelKey]}-${index}`}>
    <span title={item[labelKey]}>{item[labelKey]}</span>
    <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${Math.max(1, Number(item[valueKey] || 0) / max * 100)}%` }} /></div>
    <strong>{money(item[valueKey])}</strong>
  </div>)}</div>;
}

export default function AnalyticsPanel({ role = 'ADMIN' }) {
  const now = currentPeriod();
  const initialFrom = periodOf(Math.max(1900 * 13 + 1, keyOf(now.year, now.month) - 11));
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(now);
  const [employeeId, setEmployeeId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    const query = queryString({ fromYear: from.year, fromMonth: from.month, toYear: to.year, toMonth: to.month, ...(employeeId ? { employeeId } : {}) });
    api(`/analytics?${query}`).then((result) => { if (alive) { setData(result.data); setSelectedMonth(''); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [from.year, from.month, to.year, to.month, employeeId]);

  const validRange = keyOf(to.year, to.month) >= keyOf(from.year, from.month);
  const monthRows = useMemo(() => (data?.monthly || []).map((r, index, rows) => ({
    ...r,
    label: `${ETHIOPIAN_MONTHS[r.month - 1]} ${r.year}`,
    change: index > 0 ? Number(r.hours || 0) - Number(rows[index - 1].hours || 0) : null
  })), [data]);
  const statuses = (data?.statuses || []).map((s) => ({ label: s.status === 'SUBMITTED' ? 'Pending' : s.status, count: s.count }));
  const selected = monthRows.find((r) => `${r.year}-${r.month}` === selectedMonth);
  const setPeriodPart = (setter, key, value) => setter((old) => ({ ...old, [key]: Number(value) }));

  return <Panel title="Interactive overtime analytics">
    <div className="analytics-filters">
      <Field label="From Ethiopian year"><input type="number" min="1900" value={from.year} onChange={(e) => setPeriodPart(setFrom, 'year', e.target.value)} /></Field>
      <Field label="From month"><select value={from.month} onChange={(e) => setPeriodPart(setFrom, 'month', e.target.value)}>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
      <Field label="To Ethiopian year"><input type="number" min="1900" value={to.year} onChange={(e) => setPeriodPart(setTo, 'year', e.target.value)} /></Field>
      <Field label="To month"><select value={to.month} onChange={(e) => setPeriodPart(setTo, 'month', e.target.value)}>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
      {role !== 'REVIEWER' && <Field label="Employee trend (optional)"><select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">All employees</option>{(data?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name}{e.departmentName ? ` · ${e.departmentName}` : ''}</option>)}</select></Field>}
    </div>
    {!validRange && <Notice type="warning">The end period must not be earlier than the start period.</Notice>}
    {error && <Notice type="error">{error}</Notice>}
    {loading ? <Loading label="Loading analytics from authorized overtime records…" /> : data && <>
      <div className="analytics-grid">
        <section className="analytics-card"><h3>Monthly overtime hours</h3><p className="help-text">Select a month to inspect its recorded hours and payment.</p>
          <div className="analytics-month-bars">{monthRows.map((r) => {
            const max = Math.max(1, ...monthRows.map((x) => x.hours));
            return <button type="button" className={`analytics-month-bar ${selectedMonth === `${r.year}-${r.month}` ? 'selected' : ''}`} key={`${r.year}-${r.month}`} title={`${r.label}: ${money(r.hours)} hours · ${r.records} records${r.change == null ? '' : ` · ${r.change >= 0 ? '+' : ''}${money(r.change)} hours vs previous month`}`} onClick={() => setSelectedMonth(`${r.year}-${r.month}`)}>
              <span style={{ height: `${Math.max(3, r.hours / max * 100)}%` }} /><small>{r.month}</small>
            </button>;
          })}</div>
          {selected && <div className="analytics-selection"><strong>{selected.label}</strong> · {money(selected.hours)} hours · {selected.records} records · {money(selected.payment)} ETB</div>}
          {!monthRows.length && <div className="empty-state">No overtime records exist in this Ethiopian date range. Try a different period.</div>}
        </section>
        <section className="analytics-card"><h3>Department comparison</h3><Bars items={data.departments || []} labelKey="name" valueKey="hours" emptyText="No departmental overtime data is available in this period." /></section>
        <section className="analytics-card"><h3>Approval progress · submission count</h3><Bars items={statuses} labelKey="label" valueKey="count" emptyText="No submissions are available in this period." /></section>
        <section className="analytics-card"><h3>{employeeId ? 'Selected employee monthly trend' : 'Employee trend'}</h3><p className="help-text">{role === 'REVIEWER' ? 'Individual employee trends are not available to reviewer accounts.' : 'Choose an employee above to see their monthly overtime trend.'}</p>
          {role === 'REVIEWER' ? <div className="empty-state">Employee-level analytics are restricted for this role.</div> : employeeId ? <Bars items={monthRows} labelKey="label" valueKey="hours" emptyText="No overtime trend exists for this employee in the selected period." /> : <div className="empty-state">Select an employee to display their overtime trend.</div>}
        </section>
      </div>
    </>}
  </Panel>;
}
