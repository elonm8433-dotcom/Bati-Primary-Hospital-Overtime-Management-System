import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOvertime, normalizeInputs, hasAnyOvertime, hasOnCall
} from '../shared/calculations/overtime.js';
import {
  ethiopianToGregorian, gregorianToEthiopian, daysInEthiopianMonth,
  isEthiopianLeapYear, isValidEthiopianDate, monthCalendar, monthlyDepartmentLimit, weekdayHolidayCount
} from '../shared/calculations/ethiopianCalendar.js';
import { OVERTIME_KEYS, MAX_SUBMISSIONS, ETHIOPIAN_MONTHS } from '../shared/constants/overtime.js';

const zero = Object.fromEntries(OVERTIME_KEYS.map((key) => [key, 0]));

test('Version 14 overtime actual and weighted formulas match source', () => {
  const result = calculateOvertime(60000, {
    ...zero, NormalNight: 1, WeekendDay: 1, WeekendNight: 1, HolidayDay: 1, HolidayNight: 1
  });
  assert.equal(result.normalNight3, 3);
  assert.equal(result.normalNight4, 4);
  assert.equal(result.normalNight8, 8);
  assert.equal(result.actualHours, 63);
  assert.equal(result.weightedHours, 128);
  assert.equal(result.hourlyRate, 250);
  assert.equal(result.onCallWeightedHours, 0);
  assert.equal(result.totalPayment, 32000);
});

test('Version 14 on-call weighted factors are 30 percent of category base factors', () => {
  const result = calculateOvertime(24000, {
    ...zero, NormalNightOnCall: 1, WeekendDayOnCall: 1, WeekendNightOnCall: 1,
    HolidayDayOnCall: 1, HolidayNightOnCall: 1
  });
  assert.equal(result.actualHours, 0);
  assert.equal(result.onCallWeightedHours, (20 + 18 + 30 + 22.5 + 37.5) * 0.3);
  assert.equal(result.hourlyRate, 100);
  assert.equal(result.totalPayment, 3840);
});

test('invalid overtime values are rejected', () => {
  assert.throws(() => normalizeInputs({ ...zero, NormalNight: -1 }), /between 0 and 31/);
  assert.throws(() => normalizeInputs({ ...zero, HolidayDay: 32 }), /between 0 and 31/);
  assert.throws(() => normalizeInputs({ ...zero, WeekendDay: 'not a number' }), /between 0 and 31/);
  assert.equal(hasAnyOvertime({ ...zero, WeekendDay: 0 }), false);
  assert.equal(hasOnCall({ ...zero, NormalNightOnCall: 0 }), false);
});

test('three-submission rule and month labels are retained', () => {
  assert.equal(MAX_SUBMISSIONS, 3);
  assert.equal(ETHIOPIAN_MONTHS.length, 13);
  assert.equal(ETHIOPIAN_MONTHS[12], 'ጳጉሜ');
});

test('Ethiopian/Gregorian conversion retains Version 14 anchors', () => {
  assert.equal(ethiopianToGregorian(2019, 1, 1).toISOString().slice(0, 10), '2026-09-11');
  assert.equal(ethiopianToGregorian(2019, 4, 1).toISOString().slice(0, 10), '2026-12-10');
  assert.deepEqual(gregorianToEthiopian(new Date('2026-09-11T00:00:00Z')), { year: 2019, month: 1, day: 1 });
});

test('Pagume days and leap-year rule match original calendar', () => {
  assert.equal(isEthiopianLeapYear(2019), true);
  assert.equal(daysInEthiopianMonth(2019, 13), 6);
  assert.equal(isEthiopianLeapYear(2018), false);
  assert.equal(daysInEthiopianMonth(2018, 13), 5);
  assert.equal(isValidEthiopianDate(2018, 13, 5), true);
  assert.equal(isValidEthiopianDate(2018, 13, 6), false);
  assert.equal(isValidEthiopianDate(2019, 13, 6), true);
});

test('monthly limit uses 450 + nine per weekend day and weekday holiday', () => {
  const noHoliday = monthlyDepartmentLimit(2019, 4, [], 1);
  assert.equal(noHoliday.weekendDays, 8);
  assert.equal(noHoliday.baselineHours, 522);
  assert.equal(noHoliday.departmentLimit, 522);
  const twoWeekdayHolidays = [
    { ethiopianYear: 2019, ethiopianMonth: 4, ethiopianDay: 2 },
    { ethiopianYear: 2019, ethiopianMonth: 4, ethiopianDay: 5 }
  ];
  assert.equal(weekdayHolidayCount(twoWeekdayHolidays), 2);
  assert.equal(monthlyDepartmentLimit(2019, 4, twoWeekdayHolidays, 2).departmentLimit, 1080);
});

test('a holiday on a weekend does not increase weekday-holiday count', () => {
  const saturday = { ethiopianYear: 2019, ethiopianMonth: 4, ethiopianDay: 3 };
  assert.equal(weekdayHolidayCount([saturday]), 0);
  assert.equal(monthlyDepartmentLimit(2019, 4, [saturday], 1).departmentLimit, 522);
});
