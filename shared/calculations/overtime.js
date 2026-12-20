import { OVERTIME_KEYS, ON_CALL_KEYS } from '../constants/overtime.js';

export function normalizeInputs(input = {}) {
  const normalized = {};
  for (const key of OVERTIME_KEYS) {
    const value = input[key] === '' || input[key] == null ? 0 : Number(input[key]);
    if (!Number.isFinite(value) || value < 0 || value > 31) {
      throw new Error('Overtime day counts must be between 0 and 31.');
    }
    normalized[key] = value;
  }
  return normalized;
}

export function calculateOvertime(monthlySalary, rawInputs = {}) {
  const salary = Number(monthlySalary);
  if (!Number.isFinite(salary) || salary < 0) throw new Error('Monthly salary must be a valid non-negative number.');
  const x = normalizeInputs(rawInputs);
  const normalNight3 = x.NormalNight * 3;
  const normalNight4 = x.NormalNight * 4;
  const normalNight8 = x.NormalNight * 8;
  const weekendDayHours = x.WeekendDay * 9;
  const weekendNightHours = x.WeekendNight * 15;
  const holidayDayHours = x.HolidayDay * 9;
  const holidayNightHours = x.HolidayNight * 15;
  const actualHours = normalNight3 + normalNight4 + normalNight8 + weekendDayHours + weekendNightHours + holidayDayHours + holidayNightHours;
  const weightedHours = normalNight3 + normalNight4 * 1.25 + normalNight8 * 1.5
    + weekendDayHours * 2 + weekendNightHours * 2
    + holidayDayHours * 2.5 + holidayNightHours * 2.5;
  const onCallWeightedHours = (
    x.NormalNightOnCall * 20 + x.WeekendDayOnCall * 18 + x.WeekendNightOnCall * 30
    + x.HolidayDayOnCall * 22.5 + x.HolidayNightOnCall * 37.5
  ) * 0.30;
  const hourlyRate = salary / 30 / 8;
  return {
    ...x,
    normalNight3, normalNight4, normalNight8,
    weekendDayHours, weekendNightHours, holidayDayHours, holidayNightHours,
    actualHours, weightedHours, onCallWeightedHours, hourlyRate,
    totalPayment: (weightedHours + onCallWeightedHours) * hourlyRate
  };
}

export function sumActualHours(records = []) {
  return records.reduce((sum, record) => sum + Number(record.actualHours ?? record.ActualHours ?? 0), 0);
}

export function hasAnyOvertime(rawInputs = {}) {
  const x = normalizeInputs(rawInputs);
  return OVERTIME_KEYS.some((key) => x[key] > 0);
}

export function hasOnCall(rawInputs = {}) {
  const x = normalizeInputs(rawInputs);
  return ON_CALL_KEYS.some((key) => x[key] > 0);
}
