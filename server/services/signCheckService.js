import { Department, Employee, OvertimeRecord, SignCheck, Notification } from '../models/index.js';
import { normalizeInputs } from '../../shared/calculations/overtime.js';
import { OVERTIME_KEYS, ON_CALL_KEYS } from '../../shared/constants/overtime.js';
import { serializeRecord } from './overtimeService.js';
import { audit } from './auditService.js';
import AppError from '../utils/AppError.js';

const LABELS = {
  NormalNight: 'Normal night', WeekendDay: 'Weekend day', WeekendNight: 'Weekend night',
  HolidayDay: 'Holiday day', HolidayNight: 'Holiday night',
  NormalNightOnCall: 'Normal night on-call', WeekendDayOnCall: 'Weekend day on-call',
  WeekendNightOnCall: 'Weekend night on-call', HolidayDayOnCall: 'Holiday day on-call',
  HolidayNightOnCall: 'Holiday night on-call'
};
const valueOf = (map, key) => Number(map?.get?.(key) ?? map?.[key] ?? 0);

export async function getSignCheckContext(user, year, month, departmentId, employeeId = '') {
  year = Number(year); month = Number(month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  const department = await Department.findById(departmentId).lean();
  if (!department) throw new AppError('Select a department.');
  const employees = await Employee.find({ department: department._id, status: 'ACTIVE' }).select('fullName monthlySalary').sort({ fullName: 1 }).lean();
  if (!employeeId) return {
    isAdmin: user.role === 'ADMIN', selectedPeriod: { year, month },
    department: { id: department._id, name: department.name, workMode: department.workMode },
    employees: employees.map((e) => ({ id: e._id, name: e.fullName, salary: e.monthlySalary })), record: null, signed: null
  };
  const employee = employees.find((e) => String(e._id) === String(employeeId));
  if (!employee) throw new AppError('Select an employee from the selected department.');
  const [record, signCheck] = await Promise.all([
    OvertimeRecord.findOne({ department: department._id, employee: employee._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false }).populate('department homeDepartment', 'name'),
    SignCheck.findOne({ department: department._id, employee: employee._id, ethiopianYear: year, ethiopianMonth: month }).lean()
  ]);
  const signed = signCheck ? Object.fromEntries(OVERTIME_KEYS.map((key) => [key, valueOf(signCheck.signedInputs, key)])) : null;
  return {
    isAdmin: user.role === 'ADMIN', selectedPeriod: { year, month },
    department: { id: department._id, name: department.name, workMode: department.workMode },
    employees: employees.map((e) => ({ id: e._id, name: e.fullName, salary: e.monthlySalary })),
    employee: { id: employee._id, name: employee.fullName, salary: employee.monthlySalary },
    record: record ? serializeRecord(record) : null, signed,
    checkedBy: signCheck?.checkedByUsername || '', checkedAt: signCheck?.updatedAt || ''
  };
}

export async function saveSignCheck(user, payload) {
  const year = Number(payload.year), month = Number(payload.month);
  const department = await Department.findById(payload.departmentId);
  const employee = await Employee.findById(payload.employeeId);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  if (!department || !employee || String(employee.department) !== String(department._id)) throw new AppError('Select a valid department and employee.');
  const signed = normalizeInputs(payload.inputs || {});
  if (department.workMode === 'DUTY' && ON_CALL_KEYS.some((key) => signed[key] > 0)) throw new AppError('This department is On-duty. On-call signed fields must be zero.');
  const record = await OvertimeRecord.findOne({ department: department._id, employee: employee._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false });
  const differences = OVERTIME_KEYS.map((key) => {
    const entered = valueOf(record?.inputs, key);
    const signedDays = signed[key];
    return { field: key, label: LABELS[key], signed: signedDays, entered, diff: entered - signedDays };
  }).filter((item) => item.diff !== 0);
  const result = { match: Boolean(record) && differences.length === 0, differences, recordStatus: record?.status || 'NO_RECORD', dayLevelAvailable: false };
  await SignCheck.findOneAndUpdate(
    { department: department._id, employee: employee._id, ethiopianYear: year, ethiopianMonth: month },
    { $set: { department: department._id, employee: employee._id, employeeName: employee.fullName, signedInputs: signed, checkedBy: user._id, checkedByUsername: user.username, result } },
    { upsert: true, new: true, runValidators: true }
  );
  await audit(user, 'SIGN_CHECK', 'OvertimeRecord', record?._id || employee._id, { year, month, departmentId: department._id, employeeId: employee._id, match: result.match, differences });
  return result;
}

export async function sendCorrectionNotification(user, payload) {
  const year = Number(payload.year), month = Number(payload.month);
  const departmentId = payload.departmentId, employeeId = payload.employeeId;
  const message = String(payload.message || '').trim();
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13 || !departmentId || !employeeId || !message) {
    throw new AppError('Select the month, department and employee, and enter a correction message.');
  }
  const [record, check] = await Promise.all([
    OvertimeRecord.findOne({ department: departmentId, employee: employeeId, ethiopianYear: year, ethiopianMonth: month, isVisitor: false }),
    SignCheck.findOne({ department: departmentId, employee: employeeId, ethiopianYear: year, ethiopianMonth: month }).lean()
  ]);
  if (!record) throw new AppError('No system overtime record exists for this employee and month.', 404);
  if (record.status === 'APPROVED') throw new AppError('This record is already approved. Notifications cannot be sent for approved records.');
  if (!check || check.result?.match !== false) throw new AppError('A correction notification can only be sent after a mismatch is found.');
  record.adminNotification = message;
  record.notificationAt = new Date();
  record.notificationBy = user.username;
  record.notificationResolved = false;
  await record.save();
  await Notification.findOneAndUpdate(
    { record: record._id },
    { $set: { record: record._id, department: record.department, employee: record.employee, ethiopianYear: year, ethiopianMonth: month, message, sentBy: user._id, sentByUsername: user.username, resolved: false } },
    { upsert: true, new: true, runValidators: true }
  );
  await audit(user, 'SIGN_MISMATCH_NOTIFICATION', 'OvertimeRecord', record._id, { year, month, departmentId, employeeId, message });
  return { ok: true };
}

export async function resolveNotification(user, recordId) {
  const record = await OvertimeRecord.findById(recordId);
  if (!record) throw new AppError('Record not found.', 404);
  record.notificationResolved = true;
  await record.save();
  await Notification.updateOne({ record: record._id }, { $set: { resolved: true } });
  await audit(user, 'RESOLVE_SIGN_MISMATCH_NOTIFICATION', 'OvertimeRecord', record._id, {});
  return { ok: true };
}
