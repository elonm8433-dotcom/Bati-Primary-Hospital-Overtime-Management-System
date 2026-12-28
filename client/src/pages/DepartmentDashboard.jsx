import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, downloadFile, queryString } from '../services/api.js';
import { Button, DataTable, Field, Loading, Notice, Panel, StatusPill, StatCard, Modal } from '../components/UI.jsx';
import { PeriodFields } from '../components/PeriodFields.jsx';
import { OvertimeFields, emptyInputs } from '../components/OvertimeFields.jsx';
import { gregorianToEthiopian, ethiopianMonthName } from '../../../shared/calculations/ethiopianCalendar.js';
import { buildExcelImportMessage } from '../utils/excelImportMessage.js';
import CalendarEntry from '../components/CalendarEntry.jsx';
import AnalyticsPanel from '../components/AnalyticsPanel.jsx';

const today = () => gregorianToEthiopian(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
const money = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function DepartmentDashboard({ user, onChangePassword }) {
  const current = today();
  const [period, setPeriod] = useState({ year: current.year, month: current.month });
  const [context, setContext] = useState(null);
  const [visitorAccess, setVisitorAccess] = useState({ enabled: false, departments: [] });
  const [bulkExcelEnabled, setBulkExcelEnabled] = useState(false);
  const [pdfDownloadEnabled, setPdfDownloadEnabled] = useState(true);
  const [employeeId, setEmployeeId] = useState(user.employeeId || '');
  const [inputs, setInputs] = useState(emptyInputs());
  const [visitorMode, setVisitorMode] = useState(false);
  const [visitingDepartmentId, setVisitingDepartmentId] = useState('');
  const [visitorEmployeeId, setVisitorEmployeeId] = useState('');
  const [preview, setPreview] = useState(null);
  const [tab, setTab] = useState('entry');
  const [calendarMode, setCalendarMode] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState(null);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const entryNoticeRef = useRef(null);

  const selectedVisitorDepartment = visitorAccess.departments.find((d) => String(d.id) === String(visitingDepartmentId));
  const selectedEmployee = visitorMode
    ? selectedVisitorDepartment?.employees?.find((e) => String(e.id) === String(visitorEmployeeId))
    : context?.employees?.find((e) => String(e.id) === String(employeeId));
  const selectedEmployeeId = visitorMode ? visitorEmployeeId : employeeId;

  const loadContext = useCallback(async (showLoading = true, preserveMessage = false) => {
    if (showLoading) setLoading(true);
    if (!preserveMessage) setMessage('');
    try {
      const query = queryString(period);
      const [entry, visitor, features] = await Promise.all([
        api(`/overtime/entry-context?${query}`),
        api('/overtime/visitor-access'),
        api('/features')
      ]);
      setContext(entry.data);
      setVisitorAccess(visitor.data || visitor);
      setBulkExcelEnabled(Boolean(entry.data.bulkExcelEnabled && features.bulkExcelEnabled));
      setPdfDownloadEnabled(Boolean(features.pdfDownloadEnabled));
      setEmployeeId((old) => entry.data.employees.some((e) => String(e.id) === String(old)) ? old : (entry.data.currentEmployeeId || ''));
    } catch (error) {
      setContext(null); setMessage(error.message); setMessageType('error');
    } finally { if (showLoading) setLoading(false); }
  }, [period.year, period.month]);

  useEffect(() => { loadContext(); }, [loadContext]);
  useEffect(() => { const handler = (event) => { if (event.detail?.destination === 'report') setTab('report'); }; window.addEventListener('bati:navigate', handler); return () => window.removeEventListener('bati:navigate', handler); }, []);
  useEffect(() => { if (message && tab === 'entry' && !calendarMode) entryNoticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [message, tab, calendarMode]);
  useEffect(() => {
    if (!context || !employeeId || calendarMode || visitorMode) return;
    const previous = context.allRecords?.find((record) => String(record.employeeId) === String(employeeId) && !record.isVisitor);
    setInputs(previous && previous.status !== 'APPROVED' ? { ...emptyInputs(), ...(previous.inputs || {}) } : emptyInputs());
    setPreview(null);
  }, [context, employeeId, calendarMode, visitorMode]);

  const clearForm = () => { setInputs(emptyInputs()); setPreview(null); };
  const selectManualEmployee = (nextId) => {
    setEmployeeId(nextId); setPreview(null);
    const previous = context?.allRecords?.find((record) => String(record.employeeId) === String(nextId) && !record.isVisitor);
    // Approved records are locked: never expose their saved values in an editable form.
    if (previous && previous.status !== 'APPROVED') setInputs({ ...emptyInputs(), ...(previous.inputs || {}) });
    else setInputs(emptyInputs());
  };
  const updateInput = (key, value) => { setInputs((old) => ({ ...old, [key]: value })); setPreview(null); };

  const previewEntry = async () => {
    if (!selectedEmployeeId) { setMessage('እባክዎ ሰራተኛ ይምረጡ። / Select an employee.'); setMessageType('warning'); return; }
    setBusy(true); setMessage(''); setPreview(null);
    try {
      const body = { ...period, employeeId: selectedEmployeeId, inputs };
      if (visitorMode) body.visitingDepartmentId = visitingDepartmentId;
      const result = await api('/overtime/preview', { method: 'POST', body });
      setPreview(result.data);
      if (result.data.limit?.exceeds) {
        setMessage('The projected department overtime exceeds the monthly limit.');
        setMessageType('error');
      } else {
        setMessage('Validation completed. Confirm the details to submit, or cancel to return to editing.');
        setMessageType('success');
        setSubmitConfirmOpen(true);
      }
    } catch (error) { setMessage(error.message); setMessageType('error'); }
    finally { setBusy(false); }
  };

  const finalizeSubmission = async () => {
    if (!preview || !selectedEmployeeId || preview.limit?.exceeds) return;
    setSubmitConfirmOpen(false);
    setBusy(true); setMessage('');
    try {
      const body = { ...period, employeeId: selectedEmployeeId, inputs, isVisitor: visitorMode };
      if (visitorMode) body.visitingDepartmentId = visitingDepartmentId;
      const result = await api('/overtime', { method: 'POST', body });
      setMessage(result.data.unchanged ? `No changes detected. Submission count remains ${result.data.submissionCount}/3.` : `Submission saved. Submission count: ${result.data.submissionCount}/3. Status: PENDING.`);
      setMessageType(result.data.unchanged ? 'info' : 'success'); clearForm();
      if (visitorMode) { setVisitorEmployeeId(''); } else { setEmployeeId(''); }
      await loadContext(false);
      setTab('report');
    } catch (error) { setMessage(error.message); setMessageType('error'); }
    finally { setBusy(false); }
  };

  const downloadTemplate = async () => {
    try { await downloadFile(`/overtime/template.xlsx?${queryString(period)}`, `Overtime_Template_${period.year}_${period.month}.xlsx`); }
    catch (error) { setMessage(error.message); setMessageType('error'); }
  };
  const uploadWorkbook = async () => {
    if (!file) return;
    const body = new FormData(); body.append('file', file); body.append('year', String(period.year)); body.append('month', String(period.month));
    setBusy(true); setMessage('');
    try {
      const result = await api('/overtime/import', { method: 'POST', body });
      setFile(null);
      await loadContext(false, true);
      setMessage(buildExcelImportMessage(result.data, { admin: false }));
      setMessageType(result.data?.allApproved ? 'warning' : (Number(result.data?.rejectedCount || 0) > 0 ? 'warning' : 'success'));
    } catch (error) { setMessage(error.message); setMessageType('error'); }
    finally { setBusy(false); }
  };
  const downloadPdf = async () => {
    try { await downloadFile(`/reports/approved.pdf?${queryString(period)}`, `Bati_Overtime_${period.year}_${period.month}.pdf`); }
    catch (error) { setMessage(error.message); setMessageType('error'); }
  };

  const relevantRecords = context?.records || [];
  const pdfApplicableRecords = relevantRecords.filter((record) => !record.isVisitor || String(record.homeDepartmentId) === String(context?.department?.id));
  const nonzeroRecords = pdfApplicableRecords.filter((record) =>
    Number(record.actualHours || 0) > 0
    || Number(record.onCallWeightedHours || 0) > 0
    || ['NormalNightOnCall', 'WeekendDayOnCall', 'WeekendNightOnCall', 'HolidayDayOnCall', 'HolidayNightOnCall']
      .some((key) => Number(record.inputs?.[key] || record[key] || 0) > 0)
  );
  const pdfReady = nonzeroRecords.length > 0 && nonzeroRecords.every((record) => record.status === 'APPROVED');
  const pendingCount = relevantRecords.filter((record) => record.status === 'SUBMITTED').length;
  const rejectedCount = relevantRecords.filter((record) => record.status === 'REJECTED').length;
  const reportRows = useMemo(() => [...relevantRecords].sort((a, b) => String(a.employeeName).localeCompare(String(b.employeeName))), [relevantRecords]);
  const currentRecordsForDepartment = reportRows;

  if (loading && !context) return <div className="page-shell"><Panel><Loading label="የወር መረጃ በመጫን ላይ… / Loading department data…" /></Panel></div>;

  return <div className="page-shell">
    <div className="dashboard-greeting"><div><h2 className="section-heading amharic">የክፍል ትርፍ ሰዓት መቆጣጠሪያ</h2><div className="subheading">{context?.department?.name || user.departmentName || 'Department'} · {period.year} / {ethiopianMonthName(period.month)}</div></div>
</div>
    {message && tab !== 'entry' && <Notice type={messageType} onClose={() => setMessage('')}>{message}</Notice>}
    <nav className="breadcrumb" aria-label="Breadcrumb">Home <span>›</span> Department workspace <span>›</span> {tab === 'report' ? 'Report' : tab === 'excel' ? 'Excel' : tab === 'visitor' ? 'Visitor entry' : 'Overtime entry'}</nav>
    <div className="tabs">
      <button className={tab === 'entry' ? 'active' : ''} onClick={() => { setTab('entry'); setCalendarMode(false); setVisitorMode(false); setVisitorEmployeeId(''); clearForm(); }}>የትርፍ ሰዓት መመዝገቢያ</button>
      <button className={tab === 'report' ? 'active' : ''} onClick={() => setTab('report')}>ሪፖርት / Report</button>
      {visitorAccess.enabled && <button className={tab === 'visitor' ? 'active' : ''} onClick={() => { setTab('visitor'); setCalendarMode(false); setVisitorMode(true); setEmployeeId(''); setVisitorEmployeeId(''); clearForm(); }}>Add Visitor</button>}
      <button className={tab === 'excel' ? 'active' : ''} onClick={() => { setTab('excel'); setVisitorMode(false); }}>Excel</button>
    </div>

    <Panel title="የወር መረጃ / Ethiopian reporting period">
      <PeriodFields year={period.year} month={period.month} onYear={(year) => setPeriod((old) => ({ ...old, year }))} onMonth={(month) => setPeriod((old) => ({ ...old, month }))} />
      {context?.calendar && <div className="stats-grid">
        <StatCard label="Weekend days" value={context.calendar.weekendDays} />
        <StatCard label="Holidays (weekday + weekend)" value={context.calendar.holidayCount} />
        <StatCard label="Baseline per coverage staff" value={`${money(context.calendar.baselineHours)} h`} />
        <StatCard label="Department monthly limit" value={`${money(context.calendar.departmentLimit)} h`} />
        <StatCard label="Current entered actual hours" value={`${money(context.calendar.currentActualHours)} h`} />
        <StatCard label="Remaining actual hours" value={`${money(context.calendar.remainingHours)} h`} />
      </div>}
    </Panel>

    {tab === 'entry' && context?.calendarEntryEnabled && <div className="button-row calendar-method-switch"><Button variant={calendarMode ? 'secondary' : 'primary'} onClick={() => setCalendarMode(false)}>Manual overtime entry</Button><Button variant={calendarMode ? 'primary' : 'secondary'} onClick={() => setCalendarMode(true)}>{context?.workMode === 'ONCALL' ? 'On-call calendar entry' : 'On-duty calendar entry'}</Button></div>}
    {tab === 'entry' && calendarMode && context && <CalendarEntry context={context} period={period} onCancel={() => setCalendarMode(false)} onSubmitted={async (result) => { await loadContext(false, true); setMessage(result?.message || 'Calendar overtime submitted successfully.'); setMessageType('success'); setTab('report'); setCalendarMode(false); }} />}
    {(tab === 'visitor' || (tab === 'entry' && !calendarMode)) && <Panel title={visitorMode ? 'Add Visitor Overtime / የጎብኚ ሰራተኛ' : 'የሰራተኛ ትርፍ ሰዓት ማስገቢያ'}>
      {visitorMode ? <div className="form-grid">
        <Field label="Visiting department / የጎብኚ ክፍል"><select value={visitingDepartmentId} onChange={(e) => { setVisitingDepartmentId(e.target.value); setVisitorEmployeeId(''); clearForm(); }}><option value="">Select visitor department</option>{visitorAccess.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Employee / ሰራተኛ"><select value={visitorEmployeeId} onChange={(e) => { setVisitorEmployeeId(e.target.value); clearForm(); }} disabled={!selectedVisitorDepartment}><option value="">Select employee</option>{selectedVisitorDepartment?.employees?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      </div> : <div className="form-grid">
        <Field label="Employee / ሰራተኛ"><select value={employeeId} onChange={(e) => selectManualEmployee(e.target.value)}><option value="">Select employee</option>{context?.employees?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
        <Field label="Monthly salary (ETB)"><input readOnly value={selectedEmployee ? money(selectedEmployee.salary) : ''} /></Field>
      </div>}
      {visitorMode && <p className="help-text">Visitor work is linked to the employee's home department. It is not counted against this department's monthly actual-hours limit.</p>}
      {selectedEmployee && <>
        <div className="record-details"><div><small>Employee</small><b>{selectedEmployee.name}</b></div><div><small>Salary</small><b>{money(selectedEmployee.salary)} ETB</b></div><div><small>Entry type</small><b>{visitorMode ? 'Visitor overtime' : 'Department overtime'}</b></div></div>
        <h3 className="section-heading">የትርፍ ሰዓት ቀናት / Overtime day counts</h3>
        <OvertimeFields inputs={inputs} onChange={updateInput} salary={selectedEmployee.salary} workMode={visitorMode ? (context?.workMode || 'ONCALL') : (context?.workMode || 'ONCALL')} amharic />
        <div className="button-row"><Button disabled={busy} onClick={previewEntry}>{busy ? 'Validating…' : 'Preview and validate'}</Button><Button variant="secondary" disabled={busy} onClick={clearForm}>Clear fields</Button></div>
        {preview?.limit && <div className="record-details"><div><small>Projected department hours</small><b>{money(preview.limit.projected)} h</b></div><div><small>Department limit</small><b>{preview.limit.departmentLimit == null ? 'Not applicable to visitor' : `${money(preview.limit.departmentLimit)} h`}</b></div><div><small>Submission validation</small><b>{preview.limit.exceeds ? 'Exceeds limit' : 'Within limit'}</b></div></div>}
        {message && <div ref={entryNoticeRef} className="entry-notice-anchor"><Notice type={messageType} onClose={() => setMessage('')}>{message}</Notice></div>}
        {submitConfirmOpen && preview?.calculation && <Modal title="Confirm overtime submission" onClose={() => !busy && setSubmitConfirmOpen(false)} footer={<><Button variant="secondary" disabled={busy} onClick={() => setSubmitConfirmOpen(false)}>Cancel</Button><Button variant="success" disabled={busy} onClick={finalizeSubmission}>{busy ? 'Submitting…' : 'Confirm and submit'}</Button></>}>
          <p>Review the overtime details before submitting this record.</p>
          <div className="record-details"><div><small>Employee</small><b>{selectedEmployee?.name || '—'}</b></div><div><small>Reporting month</small><b>{ethiopianMonthName(period.month)} {period.year}</b></div><div><small>Actual overtime hours</small><b>{money(preview.calculation.actualHours)} h</b></div><div><small>Total payment</small><b>{money(preview.calculation.totalPayment)} ETB</b></div></div>
          {preview.limit?.exceeds && <Notice type="error">Submission is blocked because the monthly limit is exceeded.</Notice>}
        </Modal>}
      </>}
    </Panel>}

    {tab === 'report' && <>
      <AnalyticsPanel role="DEPARTMENT" />
      <div className="stats-grid"><StatCard label="Records in selected month" value={relevantRecords.length} /><StatCard label="Pending" value={pendingCount} /><StatCard label="Rejected" value={rejectedCount} /><StatCard label="Approved payment" value={`${money(relevantRecords.filter((r) => r.status === 'APPROVED').reduce((s, r) => s + Number(r.totalPayment || 0), 0))} ETB`} /></div>
      {relevantRecords.filter((r) => r.adminNotification || r.rejectionReason).length > 0 && <Panel title="Administrator notifications and corrections">{relevantRecords.filter((r) => r.adminNotification || r.rejectionReason).map((r) => <div className="notification-card" key={r.id}><b>{r.employeeName}</b><div>{r.adminNotification || r.rejectionReason}</div><small>{r.adminNotification ? 'Administrator notification' : 'Rejection reason'} · {r.status}</small></div>)}</Panel>}
      <Panel title="የወር ትርፍ ሰዓት ሪፖርት / Department report" actions={pdfDownloadEnabled ? <Button disabled={!pdfReady} onClick={downloadPdf}>Download approved monthly PDF</Button> : null}>
        <p className="help-text">Visitor entries are shown separately from regular entries. Status updates after administrator approval or rejection. Approved records are locked from department-user editing.</p>
        <DataTable columns={[
          { key: 'employeeName', label: 'Employee' },
          { key: 'source', label: 'Entry source', render: (r) => r.isVisitor ? `Visitor · ${r.departmentName || 'External department'}` : 'Own department' },
          { key: 'actualHours', label: 'Actual hours', render: (r) => money(r.actualHours) },
          { key: 'weightedHours', label: 'Duty weighted hours', render: (r) => money(r.weightedHours) },
          ...(context?.workMode === 'ONCALL' ? [{ key: 'onCallWeightedHours', label: 'Weighted on-call hours', render: (r) => money(r.onCallWeightedHours) }] : []),
          { key: 'totalWeightedHours', label: 'Total weighted hours', render: (r) => money(Number(r.weightedHours || 0) + Number(r.onCallWeightedHours || 0)) },
          { key: 'totalPayment', label: 'Payment (ETB)', render: (r) => money(r.totalPayment) },
          { key: 'submissionCount', label: 'Submissions', render: (r) => `${r.submissionCount}/3` },
          { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> }
        ]} rows={currentRecordsForDepartment} empty="No overtime records for this Ethiopian month." />
        {pdfDownloadEnabled && nonzeroRecords.length > 0 && !pdfReady && <Notice type="warning">The PDF becomes available after all applicable nonzero overtime records for this month have been approved.</Notice>}
      </Panel>
    </>}

    {tab === 'excel' && <Panel title="Excel template and upload">
      {!bulkExcelEnabled ? <Notice type="warning">Excel upload/download is disabled by the administrator.</Notice> : visitorMode ? <Notice type="warning">Visitor records cannot be entered through the department Excel template. Use Add Visitor to submit them.</Notice> : <>
        <p className="help-text">Download the selected-month template containing active employees in your own department. Enter the day counts only; do not change employee names, IDs or salary. Invalid workbooks are rejected before saving.</p>
        <div className="button-row"><Button variant="secondary" onClick={downloadTemplate}>Download department Excel template</Button></div>
        <div className="form-grid"><Field label="Completed workbook (.xlsx)"><input className="file-input" type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field><div className="button-row"><Button disabled={!file || busy} onClick={uploadWorkbook}>{busy ? 'Validating and importing…' : 'Upload and submit Excel'}</Button></div></div>
      </>}
    </Panel>}
    <div className="footer">Bati Primary Hospital · Department overtime portal · የባቲ መጀመሪያ ደረጃ ሆስፒታል</div>
  </div>;
}
