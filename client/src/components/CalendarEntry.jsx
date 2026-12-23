import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { Button, Modal, Notice, Panel } from './UI.jsx';

const initial = (name = '') => String(name || '').trim().replace(/^ዶ\s*\/\s*ር\s*/, '').trim().charAt(0) || '?';

export default function CalendarEntry({ context, period, onSubmitted, onCancel }) {
  const [assignments, setAssignments] = useState([]);
  const [normalDays, setNormalDays] = useState([]);
  const [normalDaySlots, setNormalDaySlots] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const messageRef = useRef(null);
  const days = context?.calendar?.days || [];
  const employees = context?.employees || [];
  const coverage = Number(context?.department?.coverage || 1);
  const isOnCall = context?.workMode === 'ONCALL';
  useEffect(() => { if (message) messageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [message]);
  useEffect(() => {
    // Calendar entry intentionally starts blank when reopened; prior calendar selections are not restored.
    setAssignments([]); setNormalDays([]); setNormalDaySlots([]);
    setMessage('');
    setConfirmOpen(false);
  }, [context?.calendar?.year, context?.calendar?.month, context?.workMode]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const item of assignments) {
      const key = `${item.day}:${item.slot}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [assignments]);
  const selected = (employeeId, day, slot) => assignments.some((x) => x.employeeId === employeeId && x.day === day && x.slot === slot);
  const toggle = (employeeId, day, slot) => {
    setMessage('');
    const exists = selected(employeeId, day, slot);
    if (exists) {
      setAssignments((old) => old.filter((x) => !(x.employeeId === employeeId && x.day === day && x.slot === slot)));
      return;
    }
    const used = counts.get(`${day}:${slot}`) || 0;
    if (used >= coverage) {
      setMessage(`Maximum employee coverage reached for day ${day} (${slot === 'NORMAL' ? 'normal night' : slot.toLowerCase()}). Department coverage: ${coverage}.`);
      setMessageType('warning');
      return;
    }
    setAssignments((old) => [...old, { employeeId, day, slot }]);
  };
  const submit = async () => {
    if (!assignments.length) { setMessage('Select at least one calendar cell before submitting.'); setMessageType('warning'); return; }
    setConfirmOpen(true);
  };
  const confirmSubmit = async () => {
    setBusy(true); setMessage('');
    try {
      const result = await api('/overtime/calendar-submit', { method: 'POST', body: { ...period, assignments, normalDays, normalDaySlots } });
      setConfirmOpen(false);
      setAssignments([]); setNormalDays([]); setNormalDaySlots([]);
      setMessage(result.data?.message || 'Calendar entries submitted successfully.');
      setMessageType('success');
      await onSubmitted?.(result.data);
    } catch (error) { setMessage(error.message); setMessageType('error'); setConfirmOpen(false); }
    finally { setBusy(false); }
  };
  const toggleNormalDay = (day) => setNormalDays((old) => old.includes(day) ? old.filter((value) => value !== day) : [...old, day]);
  const toggleNormalDaySlot = (day, slot) => setNormalDaySlots((old) => old.some((item) => item.day === day && item.slot === slot) ? old.filter((item) => !(item.day === day && item.slot === slot)) : [...old, { day, slot }]);
  const normalSlotActive = (day, slot) => normalDaySlots.some((item) => item.day === day && item.slot === slot);
  const markerButton = (day, slot, active, label) => <button type="button" className={`calendar-normal-toggle ${active ? 'active' : ''}`} aria-label={`Mark day ${day.day} ${label} as normal duty`} aria-pressed={active} onClick={() => slot ? toggleNormalDaySlot(day.day, slot) : toggleNormalDay(day.day)} title={`${label}: ${active ? 'Normal duty' : 'On-call'}`} />;
  const renderSlot = (employee, day, slot, label) => {
    const active = selected(employee.id, day.day, slot);
    const used = counts.get(`${day.day}:${slot}`) || 0;
    return <button
      key={slot}
      type="button"
      className={`calendar-entry-cell ${active ? 'selected' : ''} ${used >= coverage && !active ? 'at-capacity' : ''}`}
      title={`${employee.name} · day ${day.day} · ${label} · ${used}/${coverage}`}
      aria-pressed={active}
      onClick={() => toggle(employee.id, day.day, slot)}
    >{active ? initial(employee.name) : ''}</button>;
  };
  return <Panel title={`${isOnCall ? 'On-call' : 'On-duty'} calendar entry · ${period.year}/${period.month}`}>
    <p className="help-text">Select the employee's cell for each day worked. For on-call departments, a weekday has one marker for its normal-night shift. Weekend and holiday dates have two independent markers above the date: the left square (D) marks day duty and the right square (N) marks night duty; a black square means that shift is normal duty, while an unmarked square remains on-call. Maximum coverage is checked independently for each date and shift. Visitor employees cannot be selected here; use Add Visitor.</p>
    <div className="calendar-legend">
      <span><i className="calendar-legend-box normal" /> Normal weekday</span>
      <span><i className="calendar-legend-box weekend" /> Weekend</span>
      <span><i className="calendar-legend-box holiday" /> Admin holiday</span>
      <span><i className="calendar-legend-box selected" /> Selected</span>
    </div>
    <div className="calendar-entry-scroll">
      <table className="calendar-entry-table">
        <thead><tr><th className="calendar-employee-head">Employee</th>{days.map((day) => <th key={day.day} className={`calendar-day-head ${day.kind.toLowerCase()}`} title={day.holidayName || day.kind}>{isOnCall && <span className="calendar-day-markers">{day.kind === 'NORMAL' ? <span className="calendar-marker-unit">{markerButton(day, null, normalDays.includes(day.day), 'night')}<small>N</small></span> : <><span className="calendar-marker-unit">{markerButton(day, 'DAY', normalSlotActive(day.day, 'DAY'), 'day')}<small>D</small></span><span className="calendar-marker-unit">{markerButton(day, 'NIGHT', normalSlotActive(day.day, 'NIGHT'), 'night')}<small>N</small></span></>}</span>}{day.day}</th>)}</tr></thead>
        <tbody>{employees.map((employee) => <tr key={employee.id}>
          <th className="calendar-employee-name" title={employee.name}>{employee.name}</th>
          {days.map((day) => <td key={day.day} className={`calendar-day-cell ${day.kind.toLowerCase()}`}>
            {day.kind === 'NORMAL' ? renderSlot(employee, day, 'NORMAL', isOnCall ? 'Normal on-call night' : 'Normal night') : <div className="calendar-split-cell">
              {renderSlot(employee, day, 'DAY', isOnCall ? 'On-call day' : 'Weekend/holiday day')}
              {renderSlot(employee, day, 'NIGHT', isOnCall ? 'On-call night' : 'Weekend/holiday night')}
            </div>}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="calendar-entry-summary">
      <span>{employees.length} employee(s)</span><span>{assignments.length} selected shift(s)</span>{isOnCall && <span>{normalDays.length + normalDaySlots.length} shift marker(s) marked as normal duty</span>}<span>Coverage per shift: {coverage}</span>
    </div>
    <div className="button-row"><Button disabled={busy || !assignments.length} onClick={submit}>Submit calendar entries</Button><Button variant="secondary" disabled={busy} onClick={() => { setAssignments([]); setNormalDays([]); setNormalDaySlots([]); }}>Clear selections</Button><Button variant="secondary" disabled={busy} onClick={onCancel}>Back to manual entry</Button></div>
    {message && <div ref={messageRef} className="entry-notice-anchor"><Notice type={messageType}>{message}</Notice></div>}
    {confirmOpen && <Modal title="Confirm calendar submission" onClose={() => !busy && setConfirmOpen(false)} footer={<><Button variant="secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>Cancel</Button><Button disabled={busy} onClick={confirmSubmit}>{busy ? 'Submitting…' : 'Confirm and submit'}</Button></>}>
      <p>Submit the selected calendar overtime entries for Ethiopian {period.year}/{period.month}?</p>
      <p><strong>{assignments.length}</strong> shift assignment(s) will be submitted. Existing employee records for this month will be updated where applicable.</p><p className="help-text">For weekend and holiday dates, day and night duty markers are independent. An unmarked shift remains on-call.</p>
    </Modal>}
  </Panel>;
}
