import React, { useEffect, useState } from 'react';
import { api, downloadFile, queryString } from '../services/api.js';
import { Button, Loading, Panel, StatCard, Notice } from '../components/UI.jsx';
import { SignCheckPage } from './SignCheckPage.jsx';
import { PeriodFields } from '../components/PeriodFields.jsx';
import { gregorianToEthiopian } from '../../../shared/calculations/ethiopianCalendar.js';
import AnalyticsPanel from '../components/AnalyticsPanel.jsx';

const today = () => gregorianToEthiopian(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
const money = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function ReviewerDashboard({ user, onChangePassword }) {
  const [tab, setTab] = useState('overview');
  const [summary, setSummary] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [period, setPeriod] = useState(today());
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const reload = async () => {
    setLoading(true); setMessage('');
    try {
      const result = await api(`/reviewer/overview?${queryString(period)}`);
      setSummary(result.summary); setDepartments(result.departmentsList || []);
    } catch (error) { setMessage(error.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { reload(); }, []);
  useEffect(() => { const handler = (event) => { const destination = event.detail?.destination; if (['payments','signcheck','overview'].includes(destination)) setTab(destination); }; window.addEventListener('bati:navigate', handler); return () => window.removeEventListener('bati:navigate', handler); }, []);

  const downloadPayments = async () => {
    try {
      await downloadFile(`/reports/all-employee-payment.xlsx?${queryString(period)}`, `All_Employee_Payment_${period.year}_${period.month}.xlsx`);
    } catch (error) { setMessage(error.message); }
  };

  return <div className="page-shell">
    <div className="dashboard-greeting"><div><h2 className="section-heading">Reviewer workspace</h2><div className="subheading">Read-only overview, paper-signature verification and payment report.</div></div></div>
    <nav className="breadcrumb" aria-label="Breadcrumb">Home <span>›</span> Reviewer workspace <span>›</span> {tab === 'payments' ? 'All Employee Payment' : tab === 'signcheck' ? 'Sign Check' : 'Overview'}</nav>
    <div className="tabs">
      <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button>
      <button className={tab === 'signcheck' ? 'active' : ''} onClick={() => setTab('signcheck')}>Sign Check</button>
      <button className={tab === 'payments' ? 'active' : ''} onClick={() => setTab('payments')}>All Employee Payment</button>
    </div>
    {message && <Notice type="error">{message}</Notice>}
    {tab === 'overview' && <Panel title="Limited system overview" actions={<Button variant="secondary" onClick={reload}>Load selected period</Button>}>
      <PeriodFields year={period.year} month={period.month} onYear={(year) => setPeriod((old) => ({ ...old, year }))} onMonth={(month) => setPeriod((old) => ({ ...old, month }))} />
      <p className="help-text">Overtime submission status and payment totals below are filtered to Ethiopian {period.year}/{period.month}.</p>
      {loading ? <Loading /> : summary && <div className="stats-grid">
        <StatCard label="Active departments" value={summary.departments} />
        <StatCard label="Active employees" value={summary.employees} />
        <StatCard label="Active users" value={summary.users} />
        <StatCard label="Pending submissions" value={summary.pending} />
        <StatCard label="Approved records" value={summary.approved} />
        <StatCard label="Rejected records" value={summary.rejected} />
        <StatCard label="Non-rejected total payment" value={`${money(summary.totalPayment)} ETB`} />
      </div>}
      <p className="help-text">Reviewer permissions are limited to overview, Sign Check and permitted payment download. Department/user management, overtime entry and approval actions are not available.</p>
    </Panel>}
    {tab === 'overview' && !loading && <AnalyticsPanel role="REVIEWER" />}
    {tab === 'signcheck' && <SignCheckPage departments={departments} isAdmin={false} />}
    {tab === 'payments' && <Panel title="Download all employee payment summary">
      <p className="help-text">Select the Ethiopian year and month. The report is organized by employees' home department.</p>
      <PeriodFields year={period.year} month={period.month} onYear={(year) => setPeriod((old) => ({ ...old, year }))} onMonth={(month) => setPeriod((old) => ({ ...old, month }))} />
      <Button onClick={downloadPayments}>Download formatted Excel report</Button>
    </Panel>}
  </div>;
}
