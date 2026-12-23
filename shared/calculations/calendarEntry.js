import { OVERTIME_KEYS } from '../constants/overtime.js';

export function mapCalendarAssignments(assignments, workMode, dayKinds, coverageEmployees = 1, normalDays = [], normalDaySlots = []) {
  if (!Array.isArray(assignments) || assignments.length === 0) throw new Error('Select at least one calendar cell before submitting.');
  const onCall = workMode === 'ONCALL';
  const normalDaySet = new Set((normalDays || []).map(Number));
  const normalDaySlotSet = new Set((normalDaySlots || []).map((item) => `${Number(item.day)}:${String(item.slot || '').toUpperCase()}`));
  const coverage = new Map();
  const seen = new Set();
  const byEmployee = new Map();
  for (const assignment of assignments) {
    const employeeId = String(assignment.employeeId || '');
    const day = Number(assignment.day);
    const slot = String(assignment.slot || '');
    const kind = dayKinds.get(day);
    if (!employeeId || !Number.isInteger(day) || !kind) throw new Error('One or more calendar assignments are invalid.');
    const validSlots = kind === 'NORMAL' ? ['NORMAL'] : ['DAY', 'NIGHT'];
    if (!validSlots.includes(slot)) throw new Error(`Invalid ${kind.toLowerCase()} calendar slot for day ${day}.`);
    const unique = `${employeeId}:${day}:${slot}`;
    if (seen.has(unique)) throw new Error('Duplicate calendar assignment detected.');
    seen.add(unique);
    const shiftKey = `${day}:${slot}`;
    const shiftCount = (coverage.get(shiftKey) || 0) + 1;
    coverage.set(shiftKey, shiftCount);
    if (shiftCount > Number(coverageEmployees || 1)) {
      throw new Error(`Maximum employee coverage reached for day ${day} (${slot === 'NORMAL' ? 'normal night' : slot.toLowerCase()}). Department coverage is ${coverageEmployees}.`);
    }
    if (!byEmployee.has(employeeId)) byEmployee.set(employeeId, Object.fromEntries(OVERTIME_KEYS.map((key) => [key, 0])));
    const markedAsDuty = kind === 'NORMAL' ? normalDaySet.has(day) : normalDaySlotSet.has(`${day}:${slot}`);
    const suffix = onCall && !markedAsDuty ? 'OnCall' : '';
    const category = kind === 'NORMAL'
      ? `NormalNight${suffix}`
      : `${kind === 'HOLIDAY' ? 'Holiday' : 'Weekend'}${slot === 'DAY' ? 'Day' : 'Night'}${suffix}`;
    byEmployee.get(employeeId)[category] += 1;
  }
  return { byEmployee, shiftCoverage: coverage };
}
