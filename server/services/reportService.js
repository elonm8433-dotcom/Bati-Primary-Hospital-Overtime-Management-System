import { Department, Employee, OvertimeRecord, Holiday } from '../models/index.js';
import { monthlyDepartmentLimit, registeredHolidayCount } from '../../shared/calculations/ethiopianCalendar.js';
import { OVERTIME_KEYS } from '../../shared/constants/overtime.js';
import { serializeRecord } from './overtimeService.js';

export async function getMonthlyDepartmentSummary(year, month, selectedDepartmentId = '') {
  const [departments, holidays, records] = await Promise.all([
    Department.find({ status: 'ACTIVE', ...(selectedDepartmentId ? { _id: selectedDepartmentId } : {}) }).sort({ name: 1 }).lean(),
    Holiday.find({ ethiopianYear: Number(year), ethiopianMonth: Number(month), status: 'ACTIVE' }).lean(),
    OvertimeRecord.find({ ethiopianYear: Number(year), ethiopianMonth: Number(month), status: { $ne: 'REJECTED' } }).lean()
  ]);
  return departments.map((department) => {
    const applicable = records.filter((r) =>
      (!r.isVisitor && String(r.department) === String(department._id))
      || (r.isVisitor && String(r.homeDepartment) === String(department._id))
    );
    const cap = monthlyDepartmentLimit(Number(year), Number(month), holidays, department.coverageEmployees);
    return {
      departmentId: department._id, department: department.name,
      coverage: department.coverageEmployees, weekendDays: cap.weekendDays,
      weekdayHolidays: cap.weekdayHolidays, baselineHours: cap.baselineHours,
      maximumHours: cap.departmentLimit,
      actualHours: applicable.reduce((sum, r) => sum + Number(r.actualHours || 0), 0),
      weightedHours: applicable.reduce((sum, r) => sum + Number(r.weightedHours || 0) + Number(r.onCallWeightedHours || 0), 0),
      payment: applicable.reduce((sum, r) => sum + Number(r.totalPayment || 0), 0)
    };
  });
}

export async function getAdminReportRows({ year, month, departmentId = '', employeeId = '', status = '', search = '', sort = 'department' }) {
  const filter = { ethiopianYear: Number(year), ethiopianMonth: Number(month) };
  if (status) filter.status = status === 'PENDING' ? 'SUBMITTED' : status;
  if (employeeId) filter.employee = employeeId;
  if (departmentId) filter.$or = [{ department: departmentId }, { homeDepartment: departmentId, isVisitor: true }];
  let records = await OvertimeRecord.find(filter).populate('department homeDepartment', 'name').lean();
  if (search) {
    const q = String(search).toLocaleLowerCase();
    records = records.filter((r) => `${r.employeeNameSnapshot} ${r.department?.name || ''} ${r.homeDepartment?.name || ''} ${r.employee}`.toLocaleLowerCase().includes(q));
  }
  const comparators = {
    employee: (a, b) => a.employeeNameSnapshot.localeCompare(b.employeeNameSnapshot),
    department: (a, b) => (a.department?.name || '').localeCompare(b.department?.name || '') || a.employeeNameSnapshot.localeCompare(b.employeeNameSnapshot),
    payment: (a, b) => b.totalPayment - a.totalPayment,
    actualHours: (a, b) => b.actualHours - a.actualHours,
    weightedHours: (a, b) => (b.weightedHours + b.onCallWeightedHours) - (a.weightedHours + a.onCallWeightedHours),
    status: (a, b) => a.status.localeCompare(b.status),
    date: (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
  };
  records.sort(comparators[sort] || comparators.employee);
  return records.map(serializeRecord);
}

function asInput(record, key) {
  return Number(record.inputs?.get?.(key) ?? record.inputs?.[key] ?? 0);
}

export async function getDepartmentApprovedEmployeeRows(departmentId, year, month) {
  const records = await OvertimeRecord.find({
    ethiopianYear: Number(year), ethiopianMonth: Number(month), status: 'APPROVED',
    $or: [
      { actualHours: { $gt: 0 } },
      { onCallWeightedHours: { $gt: 0 } },
      { 'inputs.NormalNightOnCall': { $gt: 0 } },
      { 'inputs.WeekendDayOnCall': { $gt: 0 } },
      { 'inputs.WeekendNightOnCall': { $gt: 0 } },
      { 'inputs.HolidayDayOnCall': { $gt: 0 } },
      { 'inputs.HolidayNightOnCall': { $gt: 0 } }
    ],
    $and: [{ $or: [
      { department: departmentId, isVisitor: false },
      { homeDepartment: departmentId, isVisitor: true }
    ] }]
  }).populate('employee', 'fullName').lean();
  const byEmployee = new Map();
  for (const record of records) {
    const key = String(record.employee?._id || record.employee);
    if (!byEmployee.has(key)) {
      const seed = {
        employeeId: key,
        employeeName: record.employeeNameSnapshot || record.employee?.fullName || '',
        salary: Number(record.salarySnapshot || 0),
        hourlyRate: Number(record.hourlyRate || 0),
        inputs: Object.fromEntries(OVERTIME_KEYS.map((x) => [x, 0])),
        actualHours: 0, weightedHours: 0, onCallWeightedHours: 0, totalPayment: 0
      };
      byEmployee.set(key, seed);
    }
    const target = byEmployee.get(key);
    for (const k of OVERTIME_KEYS) target.inputs[k] += asInput(record, k);
    target.actualHours += Number(record.actualHours || 0);
    target.weightedHours += Number(record.weightedHours || 0);
    target.onCallWeightedHours += Number(record.onCallWeightedHours || 0);
    target.totalPayment += Number(record.totalPayment || 0);
    if (!target.salary) target.salary = Number(record.salarySnapshot || 0);
    if (!target.hourlyRate) target.hourlyRate = Number(record.hourlyRate || 0);
  }
  return [...byEmployee.values()].sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}

export async function getPrintReportSections(year, month, selectedDepartmentId = '') {
  const departments = await Department.find({ ...(selectedDepartmentId ? { _id: selectedDepartmentId } : {}), status: { $ne: 'INACTIVE' } }).sort({ name: 1 }).lean();
  const sections = [];
  for (const department of departments) {
    const employees = await getDepartmentApprovedEmployeeRows(department._id, year, month);
    if (employees.length) sections.push({ department, employees });
  }
  return sections;
}

export async function getAllEmployeePaymentRows(year, month) {
  const [departments, employees, records] = await Promise.all([
    Department.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    Employee.find({ status: 'ACTIVE' }).populate('department', 'name').sort({ fullName: 1 }).lean(),
    // Version 14 includes all records except rejected ones in this summary.
    OvertimeRecord.find({ ethiopianYear: Number(year), ethiopianMonth: Number(month) }).lean()
  ]);
  const rows = [];
  let no = 0;
  for (const department of departments) {
    const departmentEmployees = employees.filter((e) => String(e.department?._id || e.department) === String(department._id));
    if (!departmentEmployees.length) continue;
    let deptPayment = 0, deptHours = 0;
    for (const employee of departmentEmployees) {
      const applicable = records.filter((r) => String(r.employee) === String(employee._id)
        && ((!r.isVisitor && String(r.department) === String(department._id))
          || (r.isVisitor && String(r.homeDepartment) === String(department._id))));
      const aggregate = {
        inputs: Object.fromEntries(OVERTIME_KEYS.map((k) => [k, 0])),
        onCallWeightedHours: 0, actualHours: 0, totalPayment: 0,
        hourlyRate: employee.monthlySalary / 30 / 8, salary: employee.monthlySalary, statuses: []
      };
      for (const record of applicable) {
        aggregate.statuses.push(record.status);
        if (record.status !== 'REJECTED') {
          for (const k of OVERTIME_KEYS) aggregate.inputs[k] += asInput(record, k);
          aggregate.onCallWeightedHours += Number(record.onCallWeightedHours || 0);
          aggregate.actualHours += Number(record.actualHours || 0);
          aggregate.totalPayment += Number(record.totalPayment || 0);
          if (record.salarySnapshot) aggregate.salary = Number(record.salarySnapshot);
          if (record.hourlyRate) aggregate.hourlyRate = Number(record.hourlyRate);
        }
      }
      const a = aggregate.inputs;
      const weightedWeekendDay = a.WeekendDay * 18;
      const weightedWeekendNight = a.WeekendNight * 30;
      const weightedHolidayDay = a.HolidayDay * 22.5;
      const weightedHolidayNight = a.HolidayNight * 37.5;
      rows.push([
        ++no, employee.fullName, department.name, aggregate.salary,
        a.NormalNight, weightedWeekendDay, weightedWeekendNight, weightedHolidayDay,
        weightedHolidayNight, aggregate.onCallWeightedHours, aggregate.hourlyRate,
        aggregate.totalPayment, aggregate.actualHours,
        aggregate.statuses.includes('SUBMITTED') ? 'PENDING' : aggregate.statuses.includes('REJECTED') ? 'REJECTED' : aggregate.statuses.includes('APPROVED') ? 'APPROVED' : 'PENDING'
      ]);
      deptPayment += aggregate.totalPayment;
      deptHours += aggregate.actualHours;
    }
    rows.push(['', 'DEPARTMENT TOTAL', department.name, '', '', '', '', '', '', '', '', deptPayment, deptHours, '']);
  }
  return rows;
}
