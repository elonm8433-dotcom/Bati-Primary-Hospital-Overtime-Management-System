import React, { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { Button, DataTable, Field, Notice, Panel, StatCard, StatusPill, Loading, Modal, useConfirmDialog } from '../components/UI.jsx';
import { PeriodFields } from '../components/PeriodFields.jsx';
import { OvertimeFields, emptyInputs } from '../components/OvertimeFields.jsx';
import { calculateOvertime } from '../../../shared/calculations/overtime.js';
import { gregorianToEthiopian } from '../../../shared/calculations/ethiopianCalendar.js';
import { ETHIOPIAN_MONTHS } from '../../../shared/constants/overtime.js';
import { SignCheckPage } from './SignCheckPage.jsx';
import { queryString, downloadFile } from '../services/api.js';
import { buildExcelImportMessage } from '../utils/excelImportMessage.js';
import AnalyticsPanel from '../components/AnalyticsPanel.jsx';

const today = () => gregorianToEthiopian(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
const money = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const statusText = (status) => status === 'SUBMITTED' ? 'PENDING' : status;

export default function AdminDashboard({ user, onLogout, onChangePassword, onRefresh, sidebarCollapsed = false, onSidebarCollapseChange }) {
  const [tab, setTab] = useState('overview');
  const desktopSidebarCollapsed = sidebarCollapsed;
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const reload = async () => {
    setError('');
    const result = await api('/admin/dashboard');
    setDashboard(result.data);
  };
  useEffect(() => { reload().catch((e) => setError(e.message)); }, []);
  useEffect(() => { const handler = (event) => { const destination = event.detail?.destination; if (['departments','employees','users','holidays','approval','reports','entry','signcheck','settings','datasheet','overview'].includes(destination)) setTab(destination); }; window.addEventListener('bati:navigate', handler); return () => window.removeEventListener('bati:navigate', handler); }, []);
  const canAccessSettings = Boolean(user.isPrimaryAdmin || dashboard?.canAccessSystemSettings);
  const tabs = [
    ['overview', 'Overview', '⌂'], ['departments', 'Departments', '▦'], ['employees', 'Employees', '♙'], ['users', 'Users', '♧'],
    ['holidays', 'Holiday calendar', '▣'], ['approval', 'Approval', '✓'], ['reports', 'Reports', '▤'], ['entry', 'Admin data entry', '✎'], ['signcheck', 'Sign check', '✓'], ...(canAccessSettings ? [['settings', 'System settings', '⚙']] : []),
    ...(user.isPrimaryAdmin ? [['datasheet', 'Data Sheet', '▤']] : [])
  ];
  if (!dashboard && !error) return <div className="page-shell"><Panel><Loading label="Loading administrator dashboard…" /></Panel></div>;
  return <div className={`admin-layout ${desktopSidebarCollapsed ? 'admin-sidebar-collapsed' : 'admin-sidebar-expanded'}`}>
    <aside className="admin-sidebar">
      <div className="admin-sidebar-brand">
        <span className="admin-brand-mark">BH</span>
        <span className="admin-brand-copy"><strong>BATI HOSPITAL</strong><small>ADMIN CONTROL</small></span>
        <button className="admin-nav-toggle" type="button" aria-label="Expand or collapse sidebar" title="Collapse or expand menu" onClick={() => onSidebarCollapseChange?.(!desktopSidebarCollapsed)}>☰</button>
      </div>
      <nav className="admin-nav" aria-label="Administrator navigation">
        {tabs.map(([key, label, icon]) => <button key={key} type="button" title={label} aria-label={label} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
          <span className="admin-nav-icon">{icon}</span><span className="admin-nav-label">{label}</span>
        </button>)}
      </nav>
      <div className="admin-sidebar-footer">
        <button type="button" onClick={onChangePassword}><span className="admin-nav-icon">⌑</span><span className="admin-nav-label">Change password</span></button>
        <button type="button" onClick={onLogout}><span className="admin-nav-icon">↪</span><span className="admin-nav-label">Logout</span></button>
      </div>
    </aside>
    <main className="admin-main">
      <div className="admin-main-top"><div><nav className="breadcrumb" aria-label="Breadcrumb">Home <span>›</span> Administrator <span>›</span> {tabs.find(([key]) => key === tab)?.[1] || 'Overview'}</nav><span className="admin-eyebrow">ADMINISTRATOR WORKSPACE</span><h2>{tabs.find(([key]) => key === tab)?.[1] || 'Overview'}</h2></div><span className="admin-user-chip">{user.username} · ADMIN</span></div>
      {error && <Notice type="error">{error}</Notice>}
      {dashboard && <>
      {tab === 'overview' && <Overview data={dashboard} onRefresh={reload} />}
      {tab === 'departments' && <DepartmentsPage data={dashboard} onReload={reload} />}
      {tab === 'employees' && <EmployeesPage data={dashboard} onReload={reload} />}
      {tab === 'users' && <UsersPage data={dashboard} onReload={reload} />}
      {tab === 'holidays' && <HolidaysPage onReload={reload} />}
      {tab === 'approval' && <ReportsPage data={dashboard} mode="approval" />}
      {tab === 'reports' && <ReportsPage data={dashboard} mode="reports" />}
      {tab === 'entry' && <AdminEntryPage />}
      {tab === 'signcheck' && <SignCheckPage departments={dashboard.departments.filter((d) => d.status === 'ACTIVE')} isAdmin isPrimaryAdmin={user.isPrimaryAdmin} />}
      {tab === 'settings' && canAccessSettings && <SystemSettingsPage data={dashboard} onReload={reload} />}
      {tab === 'datasheet' && user.isPrimaryAdmin && <DataSheetPage onReload={reload} data={dashboard} />}
    </>}
    </main>
  </div>;
}

function Overview({ data, onRefresh }) {
  const initial = today();
  const [period, setPeriod] = useState({ year: initial.year, month: initial.month });
  const [periodData, setPeriodData] = useState(null);
  const [periodError, setPeriodError] = useState('');
  useEffect(() => {
    let active = true;
    api(`/reports/overview-period?${queryString(period)}`).then((result) => { if (active) { setPeriodData(result.data); setPeriodError(''); } }).catch((error) => { if (active) setPeriodError(error.message); });
    return () => { active = false; };
  }, [period.year, period.month]);
  const s = data.summary;
  const cards = [
    ['Active departments', s.departments], ['Active employees', s.employees], ['Active users', s.users],
    ['Pending approvals', periodData?.pending ?? '—'], ['Approved records', periodData?.approved ?? '—'], ['Rejected records', periodData?.rejected ?? '—'],
    ['Pending payment (ETB)', money(periodData?.pendingPayment)], ['Approved payment (ETB)', money(periodData?.approvedPayment)],
    ['Selected-month total payment (ETB)', money(periodData?.totalPayment)], ['Total paid this year (ETB)', money(periodData?.yearlyPaidPayment)]
  ];
  return <>
    <Panel title="Overview" actions={<Button variant="secondary" onClick={onRefresh}>Refresh dashboard</Button>}>
      <div className="inline-filters"><Field label="Ethiopian year"><input type="number" min="1900" value={period.year} onChange={(e) => setPeriod({ ...period, year: Number(e.target.value) })} /></Field><Field label="Month"><select value={period.month} onChange={(e) => setPeriod({ ...period, month: Number(e.target.value) })}>{ETHIOPIAN_MONTHS.map((month, i) => <option key={month} value={i + 1}>{month}</option>)}</select></Field></div>
      {periodError && <Notice type="error">{periodError}</Notice>}
      <div className="stats-grid">{cards.map(([label, value]) => <StatCard key={label} label={label} value={value} />)}</div>
    </Panel>
    <AnalyticsPanel role="ADMIN" />
    <Panel title="Items requiring attention">
      <div className="stats-grid"><StatCard label="Pending submissions" value={periodData?.pending ?? 0} /><StatCard label="Inactive departments" value={s.inactiveDepartments} /><StatCard label="Inactive employees" value={s.inactiveEmployees} /><StatCard label="Inactive users" value={s.inactiveUsers} /></div>
    </Panel>
    <Panel title={`Recent overtime activity · ${ETHIOPIAN_MONTHS[period.month - 1]} ${period.year}`}>
      <DataTable columns={[
        { key: 'employeeName', label: 'Employee' }, { key: 'departmentName', label: 'Department' },
        { key: 'period', label: 'Ethiopian period', render: (r) => `${r.ethiopianYear}/${r.ethiopianMonth} · ${ETHIOPIAN_MONTHS[r.ethiopianMonth - 1]}` },
        { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
        { key: 'totalPayment', label: 'Payment (ETB)', render: (r) => money(r.totalPayment) },
        { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> }
      ]} rows={periodData?.records || []} />
    </Panel>
  </>;
}

function DepartmentsPage({ data, onReload }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const empty = { name: '', coverageEmployees: 1, workMode: 'ONCALL', visitorType: 'STATIC', status: 'ACTIVE' };
  const [form, setForm] = useState(empty); const [editing, setEditing] = useState('');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(''); const [page, setPage] = useState(1); const pageSize = 8;
  const filteredDepartments = data.departments.filter((d) => d.name.toLowerCase().includes(search.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filteredDepartments.length / pageSize));
  const pageDepartments = filteredDepartments.slice((page - 1) * pageSize, page * pageSize);
  const formRef = useRef(null);
  const startEdit = (department) => { setEditing(department._id); setForm({ name: department.name, coverageEmployees: department.coverageEmployees, workMode: department.workMode, visitorType: department.visitorType, status: department.status }); setMessage(''); requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const clear = () => { setEditing(''); setForm(empty); };
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      await api(editing ? `/departments/${editing}` : '/departments', { method: editing ? 'PATCH' : 'POST', body: form });
      setMessage(editing ? 'Department updated.' : 'Department created.'); clear(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const remove = async (department) => {
    if (!(await confirm(`Delete department ${department.name}?`, 'Delete department'))) return;
    try { await api(`/departments/${department._id}`, { method: 'DELETE' }); setMessage('Department deleted.'); await onReload(); }
    catch (e) { setMessage(e.message); }
  };
  return <>{confirmDialog}
    <div ref={formRef} className="edit-form-anchor"><Panel title={editing ? 'Update department' : 'Create department'}>
      <form onSubmit={save}>
        <div className="form-grid three-columns">
          <Field label="Department name"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Employees covering overtime"><input type="number" min="1" step="1" required value={form.coverageEmployees} onChange={(e) => setForm({ ...form, coverageEmployees: Number(e.target.value) })} /></Field>
          <Field label="Overtime program"><select value={form.workMode} onChange={(e) => setForm({ ...form, workMode: e.target.value })}><option value="ONCALL">On-call (10 categories)</option><option value="DUTY">On-duty (5 normal categories)</option></select></Field>
          <Field label="Department type"><select value={form.visitorType} onChange={(e) => setForm({ ...form, visitorType: e.target.value })}><option value="STATIC">STATIC</option><option value="VISITOR">VISITOR</option></select></Field>
          <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>
        </div>
        <div className="button-row"><Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save department' : 'Create department'}</Button>{editing && <Button type="button" variant="secondary" onClick={clear}>Cancel edit</Button>}</div>
      </form>{message && <Notice type="info">{message}</Notice>}
    </Panel></div>
    <Panel title="Departments">
      <Field label="Search department"><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Type a department name" /></Field>
      <DataTable columns={[
        { key: 'name', label: 'Department' }, { key: 'coverageEmployees', label: 'Coverage staff' }, { key: 'employeeCount', label: 'Active employees' },
        { key: 'userCount', label: 'Active users' }, { key: 'visitorType', label: 'Type' }, { key: 'workMode', label: 'Program' },
        { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        { key: 'actions', label: 'Actions', render: (r) => <div className="actions-cell"><Button className="tiny" onClick={() => startEdit(r)}>Edit</Button><Button className="tiny" variant="danger" onClick={() => remove(r)}>Delete</Button></div> }
      ]} rows={pageDepartments} empty="No departments match your search." />
      <div className="button-row pagination-controls"><span>Page {page} of {pageCount} · {filteredDepartments.length} department(s)</span><Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button><Button variant="secondary" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>Next</Button></div>
    </Panel>
  </>;
}

function EmployeesPage({ data, onReload }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const blank = { fullName: '', departmentId: '', monthlySalary: '', status: 'ACTIVE' };
  const [form, setForm] = useState(blank); const [editing, setEditing] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState(''); const [search, setSearch] = useState('');
  const employeeListRef = useRef(null);
  const chooseDepartment = (id) => { setDepartmentFilter(id); requestAnimationFrame(() => employeeListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const visible = data.employees.filter((e) => (!departmentFilter || String(e.department?._id || e.department) === departmentFilter)
    && (!search || `${e.fullName} ${e._id}`.toLowerCase().includes(search.toLowerCase())));
  const startEdit = (employee) => {
    setEditing(employee._id); setForm({ fullName: employee.fullName, departmentId: employee.department?._id || employee.department, monthlySalary: employee.monthlySalary, status: employee.status }); setMessage('');
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const clear = () => { setEditing(''); setForm(blank); };
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      await api(editing ? `/employees/${editing}` : '/employees', { method: editing ? 'PATCH' : 'POST', body: { ...form, monthlySalary: Number(form.monthlySalary) } });
      setMessage(editing ? 'Employee updated.' : 'Employee created.'); clear(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const remove = async (employee) => {
    if (!(await confirm(`Delete employee ${employee.fullName}?`, 'Delete employee'))) return;
    try { await api(`/employees/${employee._id}`, { method: 'DELETE' }); setMessage('Employee deleted.'); await onReload(); }
    catch (e) { setMessage(e.message); }
  };
  return <>{confirmDialog}
    <div ref={formRef} className="edit-form-anchor"><Panel title={editing ? 'Update employee' : 'Create employee'}>
      <form onSubmit={save}><div className="form-grid three-columns">
        <Field label="Department"><select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}><option value="">Select department</option>{data.departments.filter((d) => d.status === 'ACTIVE').map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></Field>
        <Field label="Full name"><input required list="available-employee-names" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /><datalist id="available-employee-names">{data.employees.filter((e) => !form.departmentId || String(e.department?._id || e.department) === String(form.departmentId)).filter((e) => !form.fullName || e.fullName.toLowerCase().includes(form.fullName.toLowerCase())).slice(0, 12).map((e) => <option key={e._id} value={e.fullName} />)}</datalist></Field>
        <Field label="Monthly salary (ETB)"><input required type="number" min="0.01" step="0.01" value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} /></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>
      </div><div className="button-row"><Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save employee' : 'Create employee'}</Button>{editing && <Button type="button" variant="secondary" onClick={clear}>Cancel</Button>}</div></form>
      {message && <Notice type="info">{message}</Notice>}
    </Panel></div>
    <Panel title="Employees by department" className="employee-management-panel">
      <div className="inline-filters"><Field label="Department"><select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}><option value="">All departments</option>{data.departments.map((d) => <option value={d._id} key={d._id}>{d.name}</option>)}</select></Field>
        <Field label="Search name or employee ID"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employees" /></Field></div>
      <div className="employee-groups-layout">
        <aside className="department-quick-nav">
          <div className="department-quick-title">Departments</div>
          <button className={!departmentFilter ? 'department-quick-button active' : 'department-quick-button'} onClick={() => chooseDepartment('')}>All departments <b>{data.employees.length}</b></button>
          {data.departments.map((d) => { const count = data.employees.filter((e) => String(e.department?._id || e.department) === String(d._id)).length; return <button key={d._id} className={departmentFilter === String(d._id) ? 'department-quick-button active' : 'department-quick-button'} onClick={() => chooseDepartment(String(d._id))}>{d.name}<b>{count}</b></button>; })}
        </aside>
        <div className="employee-groups-content" ref={employeeListRef}>
          {(departmentFilter ? data.departments.filter((d) => String(d._id) === departmentFilter) : data.departments).map((department) => {
            const group = visible.filter((e) => String(e.department?._id || e.department) === String(department._id));
            return <section className="employee-department-group" key={department._id}>
              <div className="employee-group-heading"><div><h3>{department.name}</h3><span>{group.length} employee(s) shown · {data.employees.filter((e) => String(e.department?._id || e.department) === String(department._id)).length} total</span></div><span className="employee-count-chip">{group.length}</span></div>
              <DataTable columns={[
                { key: '_id', label: 'Employee ID', render: (r) => String(r._id).slice(-8).toUpperCase() },
                { key: 'fullName', label: 'Full name' },
                { key: 'monthlySalary', label: 'Monthly salary', render: (r) => money(r.monthlySalary) },
                { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
                { key: 'actions', label: 'Actions', render: (r) => <div className="actions-cell"><Button className="tiny" onClick={() => startEdit(r)}>Edit</Button><Button className="tiny" variant="danger" onClick={() => remove(r)}>Delete</Button></div> }
              ]} rows={group} empty="No employees match this department and search." />
            </section>;
          })}
        </div>
      </div>
      <p className="help-text">Employees with overtime history or a linked user account cannot be deleted. Set them inactive instead.</p>
    </Panel>
  </>;
}

function DataSheetPage({ onReload, data }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [sheets, setSheets] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [records, setRecords] = useState([]);
  const [monthlyDepartmentSearch, setMonthlyDepartmentSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [searchYear, setSearchYear] = useState(today().year);
  const [searchMonth, setSearchMonth] = useState('');
  const [searchDepartment, setSearchDepartment] = useState('');
  const [searchEmployee, setSearchEmployee] = useState('');
  const [departmentSearchText, setDepartmentSearchText] = useState('');
  const [employeeSearchText, setEmployeeSearchText] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const searchEmployees = (data?.employees || []).filter((e) => (!searchDepartment || String(e.department?._id || e.department) === String(searchDepartment)) && `${e.fullName} ${e.department?.name || ''}`.toLowerCase().includes(employeeSearchText.toLowerCase()));
  const searchDepartments = (data?.departments || []).filter((d) => d.name.toLowerCase().includes(departmentSearchText.toLowerCase()));
  const runDataSearch = async () => {
    setBusy(true); setMessage('');
    try { const qs = new URLSearchParams({ year: String(searchYear), ...(searchMonth ? { month: searchMonth } : {}), ...(searchDepartment ? { departmentId: searchDepartment } : {}), ...(searchEmployee ? { employeeId: searchEmployee } : {}) }); const result = await api(`/admin/data-sheets/search?${qs}`); setSearchResults(result.records || []); }
    catch (e) { setMessage(e.message); setSearchResults(null); } finally { setBusy(false); }
  };
  const loadSheets = async () => {
    const result = await api('/admin/data-sheets');
    setSheets(result.sheets || []);
  };
  useEffect(() => { loadSheets().catch((e) => setMessage(e.message)); }, []);
  const openMonth = async (year, month) => {
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${year}/${month}`);
      setSelectedYear(year); setSelectedMonth(month); setRecords(result.records || []); setMonthlyDepartmentSearch('');
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const deleteMonth = async () => {
    if (!selectedYear || !selectedMonth) return;
    const label = `${ETHIOPIAN_MONTHS[selectedMonth - 1]}-${selectedYear}`;
    if (!(await confirm(`PERMANENTLY DELETE ${label}? All overtime records in this month will be removed from the system and reports. This cannot be undone. Make sure you have downloaded and safely stored the data.`, 'Permanently delete monthly data'))) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${selectedYear}/${selectedMonth}`, { method: 'DELETE' });
      setMessage(result.message || 'Monthly data log deleted.'); setSelectedMonth(null); setRecords([]);
      await loadSheets(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const deleteDepartmentData = async (department) => {
    const label = `${ETHIOPIAN_MONTHS[selectedMonth - 1]}-${selectedYear}`;
    if (!(await confirm(`PERMANENTLY DELETE ALL ${department.name} OVERTIME DATA FROM ${label}? Other departments and months will remain unchanged. This cannot be undone.`, 'Delete department data'))) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${selectedYear}/${selectedMonth}/departments/${department.id}`, { method: 'DELETE' });
      setMessage(result.message || 'Department data deleted from this monthly log.');
      try { const refreshed = await api(`/admin/data-sheets/${selectedYear}/${selectedMonth}`); setRecords(refreshed.records || []); }
      catch { setSelectedMonth(null); setRecords([]); }
      await loadSheets(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const deleteEmployeeData = async (department, employee) => {
    const label = `${ETHIOPIAN_MONTHS[selectedMonth - 1]}-${selectedYear}`;
    if (!(await confirm(`PERMANENTLY DELETE ${employee.name}'S OVERTIME DATA FROM ${department.name} IN ${label}? Only this employee's data in this department and month will be removed. The employee profile and other months will remain unchanged.`, 'Delete employee overtime data'))) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${selectedYear}/${selectedMonth}/departments/${department.id}/employees/${employee.id}`, { method: 'DELETE' });
      setMessage(result.message || 'Employee data deleted from this monthly log.');
      try { const refreshed = await api(`/admin/data-sheets/${selectedYear}/${selectedMonth}`); setRecords(refreshed.records || []); }
      catch { setSelectedMonth(null); setRecords([]); }
      await loadSheets(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const deleteSearchRecord = async (record) => {
    const departmentId = String(record.department?._id || record.department || '');
    const employeeId = String(record.employee?._id || record.employee || '');
    const month = Number(record.ethiopianMonth); const year = Number(record.ethiopianYear);
    if (!departmentId || !employeeId) { setMessage('This searched record does not have the department and employee identifiers needed for deletion.'); return; }
    if (!(await confirm(`Permanently delete ${record.employeeNameSnapshot}'s ${ETHIOPIAN_MONTHS[month - 1]} ${year} overtime record?`, 'Delete searched overtime record'))) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${year}/${month}/departments/${departmentId}/employees/${employeeId}`, { method: 'DELETE' });
      setMessage(result.message || 'Searched overtime record deleted.');
      await runDataSearch(); await loadSheets(); await onReload();
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const deleteYear = async (year) => {
    if (!(await confirm(`PERMANENTLY DELETE THE ENTIRE ${year} DATA SHEET? Every monthly overtime record for this year will be removed from the system and reports. This cannot be undone. Download and safely store the data first.`, 'Delete yearly data sheet'))) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/admin/data-sheets/${year}`, { method: 'DELETE' });
      setMessage(result.message || `${year} data sheet deleted.`); setSelectedYear(null); setSelectedMonth(null); setRecords([]);
      await loadSheets(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const departments = [...new Map(records.map((r) => [String(r.department?._id || r.department || 'unknown'), {
    id: String(r.department?._id || r.department || 'unknown'), name: r.department?.name || 'Unassigned department'
  }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const selectedSheet = sheets.find((sheet) => sheet.year === selectedYear);
  return <>{confirmDialog}
    <Panel title="Search overtime data · all 13 Ethiopian months">
      <p className="help-text">Choose a year and optionally a month or department. Employee search works across all departments, or narrows to the selected department. After opening a monthly archive, use its department search to filter that month's records.</p>
      <div className="form-grid three-columns">
        <Field label="Ethiopian year"><input type="number" min="1900" value={searchYear} onChange={(e) => setSearchYear(Number(e.target.value))} /></Field>
        <Field label="Month (optional)"><select value={searchMonth} onChange={(e) => { setSearchMonth(e.target.value); setSearchResults(null); }}><option value="">All 13 months</option>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
        <Field label="Search department"><input value={departmentSearchText} onChange={(e) => { setDepartmentSearchText(e.target.value); setSearchDepartment(''); setSearchEmployee(''); setSearchResults(null); }} placeholder="Type department name" /><select value={searchDepartment} onChange={(e) => { setSearchDepartment(e.target.value); setSearchEmployee(''); setSearchResults(null); }}><option value="">All departments</option>{searchDepartments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></Field>
        <Field label="Search employee (optional)"><input value={employeeSearchText} onChange={(e) => { setEmployeeSearchText(e.target.value); setSearchEmployee(''); setSearchResults(null); }} placeholder="Type employee name (all departments)" /><select value={searchEmployee} onChange={(e) => setSearchEmployee(e.target.value)}><option value="">All matching employees</option>{searchEmployees.map((e) => <option key={e._id} value={e._id}>{e.fullName} — {e.department?.name || 'No department'}</option>)}</select></Field>
      </div>
      <div className="button-row"><Button disabled={busy || !Number.isInteger(Number(searchYear)) || searchYear < 1900} onClick={runDataSearch}>{busy ? 'Searching…' : 'Search data'}</Button><Button variant="secondary" disabled={busy} onClick={() => { setSearchMonth(''); setSearchDepartment(''); setSearchEmployee(''); setDepartmentSearchText(''); setEmployeeSearchText(''); setSearchResults(null); }}>Clear filters</Button></div>
      {searchResults && <><div className="datasheet-detail-summary"><span>{searchResults.length} record(s) found</span><span>{searchMonth ? ETHIOPIAN_MONTHS[Number(searchMonth) - 1] : 'All months'} · Ethiopian year {searchYear}</span></div><DataTable columns={[
        { key: 'period', label: 'Month', render: (r) => `${ETHIOPIAN_MONTHS[Number(r.ethiopianMonth) - 1]}-${r.ethiopianYear}` },
        { key: 'department', label: 'Department', render: (r) => r.department?.name || '—' },
        { key: 'employeeNameSnapshot', label: 'Employee' },
        { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
        { key: 'weightedHours', label: 'Weighted hours', render: (r) => money(Number(r.weightedHours || 0) + Number(r.onCallWeightedHours || 0)) },
        { key: 'totalPayment', label: 'Payment (ETB)', render: (r) => money(r.totalPayment) },
        { key: 'actions', label: 'Actions', render: (r) => <Button className="tiny" variant="danger" disabled={busy} onClick={() => deleteSearchRecord(r)}>Delete</Button> }
      ]} rows={searchResults} empty="No overtime records match the selected filters." /></>}
    </Panel>
    <Panel title="Primary Administrator · Data Sheet Archive">
      <p className="help-text">Each Ethiopian year is a separate data sheet. A monthly log appears only when overtime records exist for that month. Pagume (ጳጉሜ) is treated as month 13. Deleting a log permanently removes its records, associated submission history, notifications and sign-check entries; deleted records no longer appear in reports.</p>
      {message && <Notice type="info">{message}</Notice>}
      {!sheets.length ? <div className="empty-state">No overtime data has been entered yet. Year sheets and monthly logs will appear automatically when records are saved.</div> : <div className="datasheet-year-grid">
        {sheets.map((sheet) => <button key={sheet.year} type="button" className={`datasheet-year-card ${selectedYear === sheet.year ? 'active' : ''}`} onClick={() => { setSelectedYear(sheet.year); setSelectedMonth(null); setRecords([]); }}>
          <strong>{sheet.year}</strong><span>{sheet.months.length} monthly log(s) · {sheet.recordCount} record(s)</span>
        </button>)}
      </div>}
    </Panel>
    {selectedSheet && <Panel title={`Data Sheet · Ethiopian year ${selectedYear}`}>
      <div className="datasheet-month-grid">
        {selectedSheet.months.map((item) => <button key={item.month} type="button" className={`datasheet-month-card ${selectedMonth === item.month ? 'active' : ''}`} onClick={() => openMonth(selectedYear, item.month)} disabled={busy}>
          <strong>{ETHIOPIAN_MONTHS[item.month - 1]}-{selectedYear}</strong><span>{item.recordCount} record(s) · {item.departmentCount} department(s)</span>
        </button>)}
      </div>
      <div className="button-row"><Button variant="danger" disabled={busy} onClick={() => deleteYear(selectedYear)}>Delete entire {selectedYear} data sheet</Button></div>
    </Panel>}
    {selectedMonth && <Panel title={`${ETHIOPIAN_MONTHS[selectedMonth - 1]}-${selectedYear} · Monthly data log`}>
      <Field label={`Search department in ${ETHIOPIAN_MONTHS[selectedMonth - 1]}-${selectedYear}`}><input value={monthlyDepartmentSearch} onChange={(e) => setMonthlyDepartmentSearch(e.target.value)} placeholder="Type department name" /></Field>
      <div className="datasheet-detail-summary"><span>{records.length} overtime record(s)</span><span>{departments.length} department(s)</span><span>{departments.filter((d) => d.name.toLowerCase().includes(monthlyDepartmentSearch.toLowerCase())).length} department(s) shown</span></div>
      {departments.filter((d) => d.name.toLowerCase().includes(monthlyDepartmentSearch.toLowerCase())).map((department) => {
        const group = records.filter((r) => String(r.department?._id || r.department || 'unknown') === department.id);
        const employees = [...new Map(group.map((r) => [String(r.employee?._id || r.employee || r.employeeNameSnapshot), {
          id: String(r.employee?._id || r.employee || ''), name: r.employeeNameSnapshot || 'Unnamed employee'
        }])).values()].filter((employee) => employee.id);
        return <section className="datasheet-department" key={department.id}>
          <div className="datasheet-department-heading"><h3>{department.name} <span>{group.length} record(s)</span></h3><Button className="tiny" variant="danger" disabled={busy || department.id === 'unknown'} onClick={() => deleteDepartmentData(department)}>Delete all department data</Button></div>
          <div className="datasheet-employee-delete-list"><strong>Delete one employee's data in this month</strong>{employees.map((employee) => <div className="datasheet-employee-delete-row" key={employee.id}><span>{employee.name}</span><Button className="tiny" variant="danger" disabled={busy} onClick={() => deleteEmployeeData(department, employee)}>Delete employee data</Button></div>)}</div>
          <DataTable columns={[
            { key: 'employeeNameSnapshot', label: 'Employee' },
            { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
            { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
            { key: 'weightedHours', label: 'Weighted hours', render: (r) => money(Number(r.weightedHours || 0) + Number(r.onCallWeightedHours || 0)) },
            { key: 'totalPayment', label: 'Payment (ETB)', render: (r) => money(r.totalPayment) },
            { key: 'createdByUsername', label: 'Entered by', render: (r) => r.createdByUsername || '—' }
          ]} rows={group} />
        </section>;
      })}
      <div className="button-row"><Button variant="danger" disabled={busy} onClick={deleteMonth}>Delete this monthly data log permanently</Button><Button variant="secondary" disabled={busy} onClick={() => { setSelectedMonth(null); setRecords([]); setMonthlyDepartmentSearch(''); }}>Back to monthly logs</Button></div>
      <p className="help-text">Permanent deletion cannot be reversed. Download and store the required report outside the system before deleting this log.</p>
    </Panel>}
    {busy && <Panel><Loading label="Processing data sheet…" /></Panel>}
  </>;
}

function UsersPage({ data, onReload }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const blank = { username: '', password: '', role: 'DEPARTMENT', departmentId: '', employeeId: '', canAddVisitor: false, status: 'ACTIVE' };
  const [form, setForm] = useState(blank); const [editing, setEditing] = useState('');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const filteredUsers = data.users.filter((u) => {
    const departmentId = String(u.department?._id || u.department || '');
    const departmentName = u.department?.name || '';
    const query = userSearch.trim().toLowerCase();
    const matchesDepartment = !departmentFilter || departmentId === departmentFilter;
    const matchesSearch = !query || [u.username, u.role, departmentName, u.employee?.fullName]
      .filter(Boolean).some((value) => String(value).toLowerCase().includes(query));
    return matchesDepartment && matchesSearch;
  });
  const formRef = useRef(null);
  const resetFormRef = useRef(null);
  const [resetTarget, setResetTarget] = useState(''); const [temporaryPassword, setTemporaryPassword] = useState('');
  const resetUser = data.users.find((u) => String(u._id) === String(resetTarget));
  useEffect(() => {
    if (resetTarget) {
      requestAnimationFrame(() => {
        resetFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        resetFormRef.current?.querySelector('input')?.focus({ preventScroll: true });
      });
    }
  }, [resetTarget]);
  const eligibleEmployees = data.employees.filter((e) => e.status === 'ACTIVE' && (!form.departmentId || String(e.department?._id || e.department) === form.departmentId));
  const startEdit = (u) => { setResetTarget(''); setTemporaryPassword(''); setEditing(u._id); setForm({ username: u.username, password: '', role: u.role, departmentId: u.department?._id || u.department || '', employeeId: u.employee?._id || u.employee || '', canAddVisitor: Boolean(u.canAddVisitor), status: u.status }); setMessage(''); requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const clear = () => { setEditing(''); setForm(blank); };
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const body = { username: form.username, role: form.role, departmentId: form.role === 'DEPARTMENT' ? form.departmentId : undefined, employeeId: form.role === 'DEPARTMENT' ? form.employeeId : undefined, canAddVisitor: form.role === 'DEPARTMENT' && form.canAddVisitor, status: form.status };
      if (!editing) body.password = form.password;
      await api(editing ? `/users/${editing}` : '/users', { method: editing ? 'PATCH' : 'POST', body });
      setMessage(editing ? 'User updated.' : 'User created.'); clear(); await onReload();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const startReset = (u) => {
    setEditing('');
    setResetTarget(u._id);
    setTemporaryPassword('');
    setMessage('');
  };
  const resetPassword = async (event) => {
    event.preventDefault();
    if (!resetTarget || !temporaryPassword) return;
    setBusy(true); setMessage('');
    try {
      await api(`/users/${resetTarget}/reset-password`, { method: 'POST', body: { newPassword: temporaryPassword } });
      setMessage('Password reset successfully. The user must change it at next login.');
      setResetTarget(''); setTemporaryPassword('');
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const toggleStatus = async (u) => {
    if (!(await confirm(`${u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'} user ${u.username}?`, 'Confirm user status change'))) return;
    try { await api(`/users/${u._id}`, { method: 'PATCH', body: { username: u.username, role: u.role, departmentId: u.department?._id || u.department, employeeId: u.employee?._id || u.employee, canAddVisitor: u.canAddVisitor, status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } }); await onReload(); }
    catch (e) { setMessage(e.message); }
  };
  const deleteUser = async (u) => {
    if (!(await confirm(`Delete user ${u.username}?`, 'Delete user'))) return;
    try { await api(`/users/${u._id}`, { method: 'DELETE' }); await onReload(); }
    catch (e) { setMessage(e.message); }
  };
  const bulkStatus = async () => {
    const target = data.users.some((u) => u.status !== 'ACTIVE' && !u.isPrimaryAdmin && !u.isCurrentUser) ? 'ACTIVE' : 'INACTIVE';
    if (!(await confirm(`${target === 'ACTIVE' ? 'Activate' : 'Deactivate'} all eligible users? Protected accounts will not change.`, 'Confirm user status change'))) return;
    try { const result = await api('/users/bulk-status', { method: 'POST', body: { status: target } }); setMessage(`${result.changed} account(s) changed.`); await onReload(); }
    catch (e) { setMessage(e.message); }
  };
  return <>{confirmDialog}
    <div ref={formRef} className="edit-form-anchor"><Panel title={editing ? 'Update authorized user' : 'Create authorized user'}>
      <form onSubmit={save}><div className="form-grid three-columns">
        <Field label="Username"><input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
        {!editing && <Field label="Temporary password (letters and numbers only)"><input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        <Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value, departmentId: '', employeeId: '', canAddVisitor: false })}><option value="DEPARTMENT">Department authorized user</option><option value="REVIEWER">Reviewer</option><option value="ADMIN">Administrator</option></select></Field>
        {form.role === 'DEPARTMENT' && <>
          <Field label="Department"><select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value, employeeId: '' })}><option value="">Select department</option>{data.departments.filter((d) => d.status === 'ACTIVE').map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></Field>
          <Field label="Link to employee (optional)"><select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}><option value="">Not linked</option>{eligibleEmployees.map((e) => <option key={e._id} value={e._id}>{e.fullName}</option>)}</select></Field>
          <Field label="Can Add Visitor"><select value={String(form.canAddVisitor)} onChange={(e) => setForm({ ...form, canAddVisitor: e.target.value === 'true' })}><option value="false">No — hide Add Visitor</option><option value="true">Yes — show Add Visitor</option></select></Field>
        </>}
        {editing && <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>}
      </div><div className="button-row"><Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save user' : 'Create user'}</Button>{editing && <Button variant="secondary" type="button" onClick={clear}>Cancel</Button>}<Button variant="secondary" type="button" onClick={bulkStatus}>Activate / deactivate all other users</Button></div></form>
      {message && !resetTarget && <Notice type="success">{message}</Notice>}
    </Panel></div>
    {resetTarget && <div ref={resetFormRef} className="edit-form-anchor"><Panel title={`Reset password${resetUser ? ` · ${resetUser.username}` : ''}`}>
      <p className="help-text">Enter a new temporary password for this account. The user will be required to change it at their next login. Use letters and numbers only.</p>
      <form onSubmit={resetPassword}>
        <div className="form-grid">
          <Field label="New temporary password"><input autoComplete="new-password" autoFocus required type="password" value={temporaryPassword} onChange={(e) => setTemporaryPassword(e.target.value)} pattern="[A-Za-z0-9]+" title="Use letters and numbers only." /></Field>
        </div>
        <div className="button-row"><Button disabled={busy || !temporaryPassword}>{busy ? 'Resetting…' : 'Confirm password reset'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => { setResetTarget(''); setTemporaryPassword(''); }}>Cancel</Button></div>
      </form>
    </Panel></div>}
    <Panel title="User accounts">
      <p className="help-text">Passwords are securely hashed and cannot be displayed. Use Reset password to issue a temporary password.</p>
      <div className="form-grid three-columns user-account-filters">
        <Field label="Search users or departments"><input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Username, role, department or employee" /></Field>
        <Field label="Filter by department"><select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}><option value="">All departments</option>{data.departments.map((d) => <option key={d._id} value={String(d._id)}>{d.name}</option>)}</select></Field>
        <div className="user-filter-count">{filteredUsers.length} of {data.users.length} user account(s)</div>
      </div>
      <DataTable columns={[
        { key: 'username', label: 'Username' }, { key: 'role', label: 'Role' },
        { key: 'department', label: 'Department', render: (r) => r.department?.name || '—' },
        { key: 'employee', label: 'Linked employee', render: (r) => r.employee?.fullName || '—' },
        { key: 'canAddVisitor', label: 'Add Visitor', render: (r) => r.canAddVisitor ? 'YES' : 'NO' },
        { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        { key: 'actions', label: 'Actions', render: (r) => <div className="actions-cell"><Button className="tiny" onClick={() => startEdit(r)}>Edit</Button><Button className="tiny" variant="secondary" onClick={() => startReset(r)}>Reset password</Button><Button className="tiny" variant={r.status === 'ACTIVE' ? 'danger' : 'success'} onClick={() => toggleStatus(r)} disabled={r.isPrimaryAdmin || r.isCurrentUser}>{r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button><Button className="tiny" variant="danger" onClick={() => deleteUser(r)} disabled={r.isPrimaryAdmin || r.isCurrentUser}>Delete</Button></div> }
       ]} rows={filteredUsers} pageSize={10} floatingHorizontalScroll />
    </Panel>
  </>;
}

function SystemSettingsPage({ data, onReload }) {
  const [enabled, setEnabled] = useState(Boolean(data.bulkExcelEnabled));
  const [pdfEnabled, setPdfEnabled] = useState(data.pdfDownloadEnabled !== false);
  const [calendarEnabled, setCalendarEnabled] = useState(Boolean(data.calendarEntryEnabled));
  const [secondarySettingsEnabled, setSecondarySettingsEnabled] = useState(Boolean(data.secondaryAdminSettingsEnabled));
  const [search, setSearch] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [year, setYear] = useState(today().year);
  const [month, setMonth] = useState(today().month);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingSettings, setSavingSettings] = useState({ excel: false, pdf: false });
  useEffect(() => setEnabled(Boolean(data.bulkExcelEnabled)), [data.bulkExcelEnabled]);
  useEffect(() => setPdfEnabled(data.pdfDownloadEnabled !== false), [data.pdfDownloadEnabled]);
  useEffect(() => setCalendarEnabled(Boolean(data.calendarEntryEnabled)), [data.calendarEntryEnabled]);
  useEffect(() => setSecondarySettingsEnabled(Boolean(data.secondaryAdminSettingsEnabled)), [data.secondaryAdminSettingsEnabled]);
  const matches = data.employees.filter((e) => `${e.fullName} ${e.department?.name || ''} ${e._id}`.toLowerCase().includes(search.toLowerCase()));
  const saveSetting = async () => {
    setSavingSettings((current) => ({ ...current, excel: true })); setMessage('');
    try { await api('/settings/bulk-excel', { method: 'PUT', body: { enabled } }); await onReload(); setMessage(`Department Excel upload is now ${enabled ? 'enabled' : 'disabled'}.`); }
    catch (e) { setMessage(e.message); } finally { setSavingSettings((current) => ({ ...current, excel: false })); }
  };
  const togglePdfSetting = async () => {
    const nextEnabled = !pdfEnabled;
    setSavingSettings((current) => ({ ...current, pdf: true })); setMessage('');
    try {
      await api('/settings/pdf-download', { method: 'PUT', body: { enabled: nextEnabled } });
      setPdfEnabled(nextEnabled);
      await onReload();
      setMessage(`Department user PDF downloads are now ${nextEnabled ? 'enabled' : 'disabled'}.`);
    } catch (e) { setMessage(e.message); } finally { setSavingSettings((current) => ({ ...current, pdf: false })); }
  };
  const saveCalendarSetting = async () => {
    setBusy(true); setMessage('');
    try { await api('/settings/calendar-entry', { method: 'PUT', body: { enabled: calendarEnabled } }); await onReload(); setMessage(`Calendar-based department entry is now ${calendarEnabled ? 'enabled' : 'disabled'}.`); }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const toggleSecondarySettings = async () => {
    const next = !secondarySettingsEnabled; setBusy(true); setMessage('');
    try { await api('/settings/secondary-admin-access', { method: 'PUT', body: { enabled: next } }); setSecondarySettingsEnabled(next); await onReload(); setMessage(`System Settings access for secondary administrators is now ${next ? 'enabled' : 'disabled'}.`); }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  const resetCount = async () => {
    if (!employeeId) return;
    setBusy(true); setMessage('');
    try { await api('/overtime/reset-trial', { method: 'POST', body: { employeeId, year, month } }); setMessage('Monthly submission count reset successfully for the selected employee.'); }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  };
  return <>
    <Panel title="Department Excel upload control">
      <p className="help-text">Enable or disable monthly Excel template download and upload for all department accounts.</p>
      <div className="settings-toggle-row"><div><b>Department Excel upload</b><span>{enabled ? 'Enabled — department users can download and upload templates.' : 'Disabled — department users cannot use Excel upload.'}</span></div><label className="settings-switch"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span /></label></div>
      <div className="button-row"><Button disabled={savingSettings.excel || enabled === Boolean(data.bulkExcelEnabled)} onClick={saveSetting}>{savingSettings.excel ? 'Saving Excel setting…' : 'Save Excel setting'}</Button></div>
    </Panel>
    <Panel title="Department user PDF download control">
      <p className="help-text">Control whether department users can see and download the approved monthly PDF report. When disabled, the PDF download button is hidden and direct download requests are blocked.</p>
      <div className="settings-toggle-row"><div><b>User PDF download</b><span>{pdfEnabled ? 'Enabled — department users can see the PDF download button when their monthly report is approved.' : 'Disabled — department users cannot see or download the PDF report.'}</span></div><Button disabled={savingSettings.pdf} variant={pdfEnabled ? 'danger' : 'success'} onClick={togglePdfSetting}>{savingSettings.pdf ? 'Saving PDF setting…' : pdfEnabled ? 'Disable user PDF download' : 'Enable user PDF download'}</Button></div>
    </Panel>
    <Panel title="Calendar-based department overtime entry">
      <p className="help-text">When enabled, department users can choose calendar entry. The system automatically shows an on-duty or on-call calendar based on the department's configured work type. Visitor employees remain excluded.</p>
      <div className="settings-toggle-row"><div><b>Department calendar entry</b><span>{calendarEnabled ? 'Enabled — eligible department users can enter overtime from the Ethiopian calendar.' : 'Disabled — department users cannot see or use calendar entry.'}</span></div><label className="settings-switch"><input type="checkbox" checked={calendarEnabled} onChange={(e) => setCalendarEnabled(e.target.checked)} /><span /></label></div>
      <div className="button-row"><Button disabled={busy || calendarEnabled === Boolean(data.calendarEntryEnabled)} onClick={saveCalendarSetting}>Save calendar entry setting</Button></div>
    </Panel>
    {data.isPrimaryAdmin && <Panel title="Secondary administrator System Settings access">
      <p className="help-text">The primary administrator always retains System Settings access. This control only determines whether secondary administrators can see and use System Settings.</p>
      <div className="settings-toggle-row"><div><b>Allow secondary administrators</b><span>{secondarySettingsEnabled ? 'Enabled — secondary administrators can access System Settings.' : 'Disabled — System Settings is hidden and blocked for secondary administrators.'}</span></div><Button disabled={busy} variant={secondarySettingsEnabled ? 'danger' : 'success'} onClick={toggleSecondarySettings}>{secondarySettingsEnabled ? 'Disable secondary access' : 'Enable secondary access'}</Button></div>
    </Panel>}
    <Panel title="Reset monthly submission count">
      <p className="help-text">Search for an employee, select the Ethiopian year and month, then reset that employee's submission count for the selected month.</p>
      <div className="form-grid three-columns">
        <Field label="Search employee"><input value={search} onChange={(e) => { setSearch(e.target.value); setEmployeeId(''); }} placeholder="Type employee name or department" /></Field>
        <Field label="Employee"><select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">Select employee</option>{matches.map((e) => <option key={e._id} value={e._id}>{e.fullName} — {e.department?.name || 'No department'}</option>)}</select></Field>
        <Field label="Ethiopian year"><input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} /></Field>
        <Field label="Month"><select value={month} onChange={(e) => setMonth(Number(e.target.value))}>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
      </div>
      <div className="button-row"><Button disabled={!employeeId || busy} onClick={resetCount}>Reset selected employee count</Button></div>
    </Panel>
    {message && <Notice type="info">{message}</Notice>}
  </>;
}

function HolidaysPage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const et = today();
  const blank = { year: et.year, month: et.month, day: 1, name: '', type: 'PUBLIC' };
  const [form, setForm] = useState(blank); const [holidays, setHolidays] = useState([]);
  const [filterYear, setFilterYear] = useState(et.year); const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(''); const [message, setMessage] = useState('');
  const load = async () => { const result = await api(`/holidays?year=${filterYear}`); setHolidays(result.holidays || []); };
  useEffect(() => { load().catch((e) => setMessage(e.message)); }, [filterYear]);
  const save = async (event) => {
    event.preventDefault(); setMessage('');
    try {
      await api(editing ? `/holidays/${editing}` : '/holidays', { method: editing ? 'PATCH' : 'POST', body: form });
      setMessage(editing ? 'Holiday updated.' : 'Holiday added.'); setEditing(''); setForm(blank); await load();
    } catch (e) { setMessage(e.message); }
  };
  const startEdit = (holiday) => { setEditing(holiday._id); setForm({ year: holiday.ethiopianYear, month: holiday.ethiopianMonth, day: holiday.ethiopianDay, name: holiday.name, type: holiday.type }); };
  const remove = async (holiday) => {
    if (!(await confirm(`Remove ${holiday.name}?`, 'Delete holiday'))) return;
    try { await api(`/holidays/${holiday._id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setMessage(e.message); }
  };
  const filtered = holidays.filter((h) => !search || h.name.toLowerCase().includes(search.toLowerCase()));
  return <>{confirmDialog}
    <Panel title={editing ? 'Edit holiday' : 'Add Ethiopian holiday / day off'}>
      <form onSubmit={save}><div className="form-grid three-columns">
        <Field label="Ethiopian year"><input type="number" min="1900" required value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} /></Field>
        <Field label="Month"><select value={form.month} onChange={(e) => setForm({ ...form, month: Number(e.target.value) })}>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{i + 1}. {m}</option>)}</select></Field>
        <Field label="Day"><input type="number" min="1" max={form.month === 13 ? 6 : 30} required value={form.day} onChange={(e) => setForm({ ...form, day: Number(e.target.value) })} /></Field>
        <Field label="Holiday name"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Type"><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="PUBLIC">Public holiday</option><option value="HOSPITAL">Hospital day off</option><option value="OTHER">Other</option></select></Field>
      </div><div className="button-row"><Button>{editing ? 'Save holiday' : 'Add holiday'}</Button>{editing && <Button type="button" variant="secondary" onClick={() => { setEditing(''); setForm(blank); }}>Cancel</Button>}</div></form>
      {message && <Notice type="info">{message}</Notice>}
      <p className="help-text">Movable and official holidays are not generated automatically. Maintain the approved list each Ethiopian year.</p>
    </Panel>
    <Panel title="Holiday calendar">
      <div className="inline-filters"><Field label="Ethiopian year"><input type="number" value={filterYear} onChange={(e) => setFilterYear(Number(e.target.value))} /></Field><Field label="Search holiday"><input value={search} onChange={(e) => setSearch(e.target.value)} /></Field></div>
      <DataTable columns={[
        { key: 'date', label: 'Ethiopian date', render: (h) => `${h.ethiopianYear}/${h.ethiopianMonth}/${h.ethiopianDay} (${ETHIOPIAN_MONTHS[h.ethiopianMonth - 1]})` },
        { key: 'name', label: 'Holiday name' }, { key: 'type', label: 'Type' },
        { key: 'actions', label: 'Actions', render: (h) => <div className="actions-cell"><Button className="tiny" onClick={() => startEdit(h)}>Edit</Button><Button className="tiny" variant="danger" onClick={() => remove(h)}>Delete</Button></div> }
      ]} rows={filtered} />
    </Panel>
  </>;
}

function ReportsPage({ data, mode = 'reports' }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const et = today();
  const [filters, setFilters] = useState({ year: et.year, month: et.month, departmentId: '', status: '', search: '', employeeId: '', sort: 'department' });
  const [records, setRecords] = useState([]); const [summary, setSummary] = useState([]);
  const [message, setMessage] = useState(''); const [loading, setLoading] = useState(false); const [hasLoaded, setHasLoaded] = useState(false);
  const [history, setHistory] = useState(null); const [approving, setApproving] = useState(null); const [rejecting, setRejecting] = useState(null); const [reason, setReason] = useState('');
  const load = async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
      setMessage('');
      setHasLoaded(false);
    }
    try {
      const result = await api(`/reports/admin?${queryString(filters)}`); setRecords(result.records || []); setSummary(result.summary || []); setHasLoaded(true);
    } catch (e) { setMessage(e.message); }
    finally { if (showLoading) setLoading(false); }
  };
  const decide = async (record, decision, rejectionReason = '') => {
    try { await api(`/overtime/${record.id}/review`, { method: 'PATCH', body: { decision, reason: rejectionReason } }); setMessage(`Record ${decision.toLowerCase()}.`); setRejecting(null); setReason(''); await load(false); }
    catch (e) { setMessage(e.message); }
  };
  const showHistory = async (record) => {
    try { const result = await api(`/overtime/records/${record.id}/history`); setHistory({ record, rows: result.history }); }
    catch (e) { setMessage(e.message); }
  };
  const generate = async () => {
    try { const result = await api('/reports/generate-print', { method: 'POST', body: { year: filters.year, month: filters.month, departmentId: filters.departmentId } }); setMessage(`Print report prepared for ${result.departments} department(s). Download the printable Excel workbook to get the PrintReport sheet.`); }
    catch (e) { setMessage(e.message); }
  };
  const exportPrint = () => downloadFile(`/reports/print.xlsx?${queryString({ year: filters.year, month: filters.month, departmentId: filters.departmentId })}`, `Bati_PrintReport_${filters.year}_${filters.month}.xlsx`).catch((e) => setMessage(e.message));
  const exportManagementSummary = () => downloadFile(`/reports/management-summary.xlsx?${queryString({ year: filters.year, month: filters.month, departmentId: filters.departmentId })}`, `Bati_Management_Summary_${filters.year}_${filters.month}.xlsx`).catch((e) => setMessage(e.message));
  const exportAll = () => downloadFile(`/reports/all-employee-payment.xlsx?${queryString({ year: filters.year, month: filters.month })}`, `Bati_All_Employee_Payment_${filters.year}_${filters.month}.xlsx`).catch((e) => setMessage(e.message));
  const returnPending = async (record) => {
    if (!(await confirm(`Return this ${record.status.toLowerCase()} record to pending?`, 'Return record to pending'))) return;
    try { await api(`/overtime/${record.id}/return-to-pending`, { method: 'POST' }); await load(false); }
    catch (e) { setMessage(e.message); }
  };
  const columns = [
    { key: 'departmentName', label: 'Department', render: (r) => r.departmentName || (r.isVisitor ? r.homeDepartmentName : '') },
    { key: 'employeeName', label: 'Employee' }, { key: 'salarySnapshot', label: 'Salary', render: (r) => money(r.salarySnapshot) },
    { key: 'normalNight', label: 'Normal night', render: (r) => money(r.NormalNight) },
    { key: 'weekendDay', label: 'Weekend day', render: (r) => money(r.WeekendDay) },
    { key: 'weekendNight', label: 'Weekend night', render: (r) => money(r.WeekendNight) },
    { key: 'holidayDay', label: 'Holiday day', render: (r) => money(r.HolidayDay) },
    { key: 'holidayNight', label: 'Holiday night', render: (r) => money(r.HolidayNight) },
    { key: 'normalOnCall', label: 'Normal on-call', render: (r) => money(r.NormalNightOnCall) },
    { key: 'weekendDayOnCall', label: 'Weekend day on-call', render: (r) => money(r.WeekendDayOnCall) },
    { key: 'weekendNightOnCall', label: 'Weekend night on-call', render: (r) => money(r.WeekendNightOnCall) },
    { key: 'holidayDayOnCall', label: 'Holiday day on-call', render: (r) => money(r.HolidayDayOnCall) },
    { key: 'holidayNightOnCall', label: 'Holiday night on-call', render: (r) => money(r.HolidayNightOnCall) },
    { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
    { key: 'weightedHours', label: 'Duty weighted hours', render: (r) => money(r.weightedHours) },
    { key: 'onCallWeightedHours', label: 'Weighted on-call hours', render: (r) => money(r.onCallWeightedHours) },
    { key: 'hourlyRate', label: 'Hourly rate', render: (r) => money(r.hourlyRate) },
    { key: 'totalPayment', label: 'Payment (ETB)', render: (r) => money(r.totalPayment) },
    { key: 'submissionCount', label: 'Submissions', render: (r) => `${r.submissionCount}/3` },
    { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
    { key: 'source', label: 'Entry source', render: (r) => r.isVisitor ? `Visitor via ${r.departmentName}` : 'Department entry' },
    { key: 'actions', label: 'Actions', render: (r) => <div className="actions-cell">
      {r.status === 'SUBMITTED' && <><Button className="tiny" variant="success" onClick={() => setApproving(r)}>Approve</Button><Button className="tiny" variant="danger" onClick={() => { setRejecting(r); setReason(''); }}>Reject</Button></>}
      {(r.status === 'APPROVED' || r.status === 'REJECTED') && data.isPrimaryAdmin && <Button className="tiny" variant="warning" onClick={() => returnPending(r)}>Return to pending</Button>}
      <Button className="tiny" variant="secondary" onClick={() => showHistory(r)}>History</Button>
    </div> }
  ];
  const onCallKeys = new Set(['normalOnCall', 'weekendDayOnCall', 'weekendNightOnCall', 'holidayDayOnCall', 'holidayNightOnCall']);
  const dutyRecords = records.filter((record) => data.departments.find((d) => String(d._id) === String(record.departmentId))?.workMode === 'DUTY');
  const onCallRecords = records.filter((record) => data.departments.find((d) => String(d._id) === String(record.departmentId))?.workMode !== 'DUTY');
  const dutyColumns = columns.filter((column) => !onCallKeys.has(column.key));
  return <>{confirmDialog}
    <Panel title={mode === 'approval' ? 'Approval · Select reporting period and department' : 'Reports · Select reporting period and department'}>
      <div className="form-grid three-columns">
        <Field label="Ethiopian year"><input type="number" value={filters.year} onChange={(e) => setFilters({ ...filters, year: Number(e.target.value) })} /></Field>
        <Field label="Month"><select value={filters.month} onChange={(e) => setFilters({ ...filters, month: Number(e.target.value) })}>{ETHIOPIAN_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
        <Field label="Department"><select value={filters.departmentId} onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })}><option value="">All departments</option>{data.departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></Field>
        <Field label="Employee"><select value={filters.employeeId} onChange={(e) => setFilters({ ...filters, employeeId: e.target.value })}><option value="">All employees</option>{data.employees.filter((employee) => !filters.departmentId || String(employee.department?._id || employee.department) === String(filters.departmentId)).map((employee) => <option key={employee._id} value={employee._id}>{employee.fullName}</option>)}</select></Field>
        <Field label="Status"><select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option><option value="SUBMITTED">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></Field>
        <Field label="Search employee / department"><input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Name, ID or department" /></Field>
        <Field label="Sort by"><select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}><option value="employee">Employee</option><option value="department">Department</option><option value="payment">Payment (high to low)</option><option value="actualHours">Actual hours</option><option value="weightedHours">Weighted hours</option><option value="status">Status</option><option value="date">Updated date</option></select></Field>
      </div>
      <div className="button-row"><Button onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Load report'}</Button>{mode === 'reports' && <><Button variant="secondary" onClick={exportPrint}>Download printable Excel</Button><Button variant="secondary" onClick={exportAll}>Download all employee payment</Button><Button variant="secondary" onClick={exportManagementSummary}>Download management summary</Button><Button variant="secondary" onClick={generate}>Generate print report</Button></>}</div>
      {message && <Notice type="info">{message}</Notice>}
      {hasLoaded && records.length === 0 && filters.departmentId && <Notice type="warning">No overtime data for {data.departments.find((d) => String(d._id) === String(filters.departmentId))?.name || 'the selected department'} in {ETHIOPIAN_MONTHS[filters.month - 1]} {filters.year}. Select another month or department.</Notice>}
    </Panel>
    {mode === 'reports' && <Panel title="Monthly management summary"><p className="help-text">A management overview by department showing active staff, submitted records, pending/approved/rejected totals, actual and weighted hours, and payment totals by status. Use “Download management summary” above to save the same report as an Excel workbook.</p><div className="stats-grid"><StatCard label="Departments in report" value={summary.length} /><StatCard label="Employee records" value={records.length} /><StatCard label="Pending payment (ETB)" value={money(records.filter((r) => r.status === 'SUBMITTED').reduce((sum, r) => sum + Number(r.totalPayment || 0), 0))} /><StatCard label="Approved payment (ETB)" value={money(records.filter((r) => r.status === 'APPROVED').reduce((sum, r) => sum + Number(r.totalPayment || 0), 0))} /></div></Panel>}
    {mode === 'approval' && <Panel title="Department hour limits and totals"><details className="report-collapsible"><summary>Show department hour limits and totals</summary>
      <DataTable columns={[
        { key: 'department', label: 'Department' }, { key: 'coverage', label: 'Coverage staff' }, { key: 'weekendDays', label: 'Weekend days' },
        { key: 'weekdayHolidays', label: 'Weekday holidays' }, { key: 'baselineHours', label: 'Baseline per staff' },
        { key: 'maximumHours', label: 'Department limit' }, { key: 'actualHours', label: 'Actual hours entered' },
        { key: 'weightedHours', label: 'Weighted payment hours' }, { key: 'payment', label: 'Total payment (ETB)', render: (r) => money(r.payment) }
      ]} rows={summary} />
      </details></Panel>}
    {mode === 'approval' && <Panel title={`Approval records (${records.length})`}>
      <details className="report-collapsible"><summary>Duty overtime records ({dutyRecords.length})</summary><DataTable columns={dutyColumns} rows={dutyRecords} empty="No on-duty overtime records for this selection." /></details>
      <details className="report-collapsible"><summary>On-call overtime records ({onCallRecords.length})</summary><DataTable columns={columns} rows={onCallRecords} empty="No on-call overtime records for this selection." /></details>
    </Panel>}
    {mode === 'reports' && <Panel title={`Monthly overtime report (${records.length})`}>
      <DataTable columns={columns.filter((column) => column.key !== 'actions')} rows={records} />
    </Panel>}
    {approving && <Modal title={`Approve ${approving.employeeName}`} onClose={() => setApproving(null)} footer={<><Button variant="secondary" onClick={() => setApproving(null)}>Cancel</Button><Button variant="success" onClick={() => { setApproving(null); decide(approving, 'APPROVED'); }}>Confirm approval</Button></>}>
      <p>Confirm approval of this overtime submission. The approved record will be included in the authorized payment reports.</p>
      <div className="record-details"><div><small>Employee</small><b>{approving.employeeName}</b></div><div><small>Department</small><b>{approving.departmentName || '—'}</b></div><div><small>Reporting period</small><b>{approving.ethiopianYear}/{approving.ethiopianMonth}</b></div></div>
    </Modal>}
    {rejecting && <Modal title={`Reject ${rejecting.employeeName}`} onClose={() => setRejecting(null)} footer={<><Button variant="secondary" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" onClick={() => decide(rejecting, 'REJECTED', reason)} disabled={!reason.trim()}>Confirm rejection</Button></>}>
      <Field label="Rejection reason"><textarea rows="4" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain what must be corrected" /></Field>
    </Modal>}
    {history && <Modal title={`Submission history · ${history.record.employeeName}`} onClose={() => setHistory(null)}>
      <DataTable columns={[{ key: 'version', label: 'Version' }, { key: 'action', label: 'Action' }, { key: 'changedByUsername', label: 'Changed by' }, { key: 'createdAt', label: 'Date', render: (r) => new Date(r.createdAt).toLocaleString() }]} rows={history.rows} />
      {history.rows.map((r) => <details key={r._id} className="history-details"><summary>Version {r.version} · {r.action} details</summary><pre>{JSON.stringify(r.newData, null, 2)}</pre></details>)}
    </Modal>}
  </>;
}

function AdminEntryPage() {
  const et = today();
  const [options, setOptions] = useState({ departments: [], employees: [] });
  const [period, setPeriod] = useState({ year: et.year, month: et.month });
  const [departmentId, setDepartmentId] = useState(''); const [employeeId, setEmployeeId] = useState('');
  const [inputs, setInputs] = useState(emptyInputs()); const [records, setRecords] = useState([]);
  const [message, setMessage] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/overtime/admin-entry-options').then(setOptions).catch((e) => setMessage(e.message)); }, []);
  const department = options.departments.find((d) => String(d._id) === departmentId);
  const employees = options.employees.filter((e) => String(e.departmentId) === departmentId);
  const employee = employees.find((e) => String(e.id) === employeeId);
  const calculation = employee ? calculateOvertime(employee.salary, inputs) : null;
  const loadRecords = async () => {
    if (!departmentId) { setRecords([]); return; }
    const result = await api(`/overtime/records?${queryString({ year: period.year, month: period.month, departmentId })}`);
    setRecords(result.records || []);
  };
  useEffect(() => { loadRecords().catch((e) => setMessage(e.message)); }, [period.year, period.month, departmentId]);
  const updateInput = (key, value) => setInputs((prev) => ({ ...prev, [key]: value }));
  const save = async () => {
    if (!departmentId || !employeeId) { setMessage('Select a department and employee.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await api('/overtime/admin-entry', { method: 'POST', body: { ...period, departmentId, employeeId, inputs } });
      setMessage(`Saved as APPROVED. Payment: ${money(result.data.record.totalPayment)} ETB.`); await loadRecords();
    } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const template = () => downloadFile(`/overtime/template.xlsx?${queryString({ year: period.year, month: period.month, departmentId })}`, `Bati_${department?.name || 'Department'}_Overtime_Template_${period.year}_${period.month}.xlsx`).catch((e) => setMessage(e.message));
  const upload = async () => {
    if (!departmentId || !file) { setMessage('Select a department and completed Excel workbook.'); return; }
    const formData = new FormData(); formData.append('file', file); formData.append('year', period.year); formData.append('month', period.month); formData.append('departmentId', departmentId);
    setBusy(true); setMessage('');
    try {
      const result = await api('/overtime/import', { method: 'POST', body: formData });
      setFile(null);
      await loadRecords();
      setMessage(buildExcelImportMessage(result.data, { admin: true }));
    }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  return <>
    <Panel title="Administrator overtime entry">
      <p className="help-text">Enter overtime for any active employee in any active department. Administrator entries are saved directly as APPROVED in the same overtime records collection used by reports and approvals.</p>
      <PeriodFields year={period.year} month={period.month} onYear={(year) => setPeriod({ ...period, year })} onMonth={(month) => setPeriod({ ...period, month })} />
      <div className="form-grid three-columns">
        <Field label="Department"><select value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setEmployeeId(''); setInputs(emptyInputs()); }}><option value="">Select department</option>{options.departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></Field>
        <Field label="Employee"><select value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setInputs(emptyInputs()); }}><option value="">Select employee</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
        <Field label="Monthly salary (ETB)"><input readOnly value={employee ? money(employee.salary) : ''} /></Field>
      </div>
      {employee && <>
        <h3 className="section-heading">Overtime day entries</h3>
        <OvertimeFields inputs={inputs} onChange={updateInput} salary={employee.salary} workMode="ONCALL" />
        <div className="button-row"><Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save overtime as approved'}</Button><Button variant="secondary" onClick={() => setInputs(emptyInputs())}>Clear fields</Button></div>
      </>}
      {message && <Notice type="info">{message}</Notice>}
    </Panel>
    <Panel title="Department Excel template and upload (Administrator)">
      <p className="help-text">The administrator template includes all ten categories and the active employees from the selected department. Uploads are fully validated before records are saved.</p>
      <div className="button-row"><Button variant="secondary" disabled={!departmentId} onClick={template}>Download department template</Button></div>
      <div className="form-grid"><Field label="Completed Excel workbook (.xlsx)"><input className="file-input" type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field><div className="button-row"><Button disabled={!departmentId || !file || busy} onClick={upload}>Upload and save as approved</Button></div></div>
    </Panel>
    <Panel title="Selected employee department report">
      <DataTable columns={[
        { key: 'employeeName', label: 'Employee' }, { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
        { key: 'weightedHours', label: 'Duty weighted hours', render: (r) => money(r.weightedHours) },
    { key: 'onCallWeightedHours', label: 'Weighted on-call hours', render: (r) => money(r.onCallWeightedHours) },
        { key: 'totalPayment', label: 'Payment', render: (r) => money(r.totalPayment) }, { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> }
      ]} rows={records} />
    </Panel>
  </>;
}
