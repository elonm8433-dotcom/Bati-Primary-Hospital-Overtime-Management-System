import { ETHIOPIAN_MONTHS } from '../constants/overtime.js';

export function isEthiopianLeapYear(year) {
  return Number(year) % 4 === 3;
}

export function isValidEthiopianMonth(year, month) {
  return Number.isInteger(Number(year)) && Number(year) >= 1900
    && Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 13;
}

export function daysInEthiopianMonth(year, month) {
  if (!isValidEthiopianMonth(year, month)) throw new Error('Invalid Ethiopian year/month.');
  return Number(month) === 13 ? (isEthiopianLeapYear(Number(year)) ? 6 : 5) : 30;
}

export function isValidEthiopianDate(year, month, day) {
  return isValidEthiopianMonth(year, month)
    && Number.isInteger(Number(day)) && Number(day) >= 1
    && Number(day) <= daysInEthiopianMonth(Number(year), Number(month));
}

function jdnToGregorian(jdn) {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return new Date(Date.UTC(year, month - 1, day));
}

export function ethiopianToGregorian(year, month, day) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (!isValidEthiopianDate(y, m, d)) throw new Error(`Invalid Ethiopian date: ${year}/${month}/${day}`);
  const jdn = 1724221 + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + (d - 1);
  return jdnToGregorian(jdn);
}

export function gregorianToEthiopian(dateLike) {
  const input = dateLike instanceof Date ? dateLike : new Date(dateLike);
  if (Number.isNaN(input.getTime())) throw new Error('Invalid Gregorian date.');
  const utc = Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate());
  const jdn = Math.floor(utc / 86400000) + 2440588;
  let year = Math.floor((jdn - 1724221) / 365.25) + 1;
  while (ethiopianToGregorian(year, 1, 1).getTime() > utc) year -= 1;
  while (ethiopianToGregorian(year + 1, 1, 1).getTime() <= utc) year += 1;
  const start = ethiopianToGregorian(year, 1, 1).getTime();
  const dayOfYear = Math.round((utc - start) / 86400000);
  return { year, month: Math.floor(dayOfYear / 30) + 1, day: (dayOfYear % 30) + 1 };
}

export function monthCalendar(year, month) {
  const days = daysInEthiopianMonth(Number(year), Number(month));
  let weekendDays = 0;
  for (let day = 1; day <= days; day += 1) {
    const weekDay = ethiopianToGregorian(year, month, day).getUTCDay();
    if (weekDay === 0 || weekDay === 6) weekendDays += 1;
  }
  return { days, weekendDays };
}

export function weekdayHolidayCount(holidays = []) {
  const unique = new Set();
  for (const holiday of holidays) {
    const y = Number(holiday.ethiopianYear ?? holiday.EthiopianYear);
    const m = Number(holiday.ethiopianMonth ?? holiday.EthiopianMonth);
    const d = Number(holiday.ethiopianDay ?? holiday.EthiopianDay);
    const g = ethiopianToGregorian(y, m, d);
    const wd = g.getUTCDay();
    if (wd !== 0 && wd !== 6) unique.add(`${y}-${m}-${d}`);
  }
  return unique.size;
}

export function registeredHolidayCount(holidays = []) {
  return new Set(holidays.map((h) => `${h.ethiopianYear ?? h.EthiopianYear}-${h.ethiopianMonth ?? h.EthiopianMonth}-${h.ethiopianDay ?? h.EthiopianDay}`)).size;
}

export function monthlyDepartmentLimit(year, month, holidays = [], coverageEmployees = 1) {
  const { weekendDays } = monthCalendar(year, month);
  const weekdayHolidays = weekdayHolidayCount(holidays);
  const baselineHours = 450 + 9 * weekendDays + 9 * weekdayHolidays;
  return {
    weekendDays, weekdayHolidays, baselineHours,
    departmentLimit: baselineHours * Number(coverageEmployees)
  };
}

export function ethiopianMonthName(month) {
  return ETHIOPIAN_MONTHS[Number(month) - 1] || '';
}
