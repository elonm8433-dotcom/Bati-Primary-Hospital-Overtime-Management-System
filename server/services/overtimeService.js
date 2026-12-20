import mongoose from 'mongoose';
import { Department, Employee, Holiday, OvertimeRecord, OvertimeHistory, User, Notification } from '../models/index.js';
import { calculateOvertime, normalizeInputs, hasAnyOvertime, hasOnCall } from '../../shared/calculations/overtime.js';
import { monthlyDepartmentLimit, registeredHolidayCount } from '../../shared/calculations/ethiopianCalendar.js';
import { MAX_SUBMISSIONS, OVERTIME_KEYS } from '../../shared/constants/overtime.js';
import { audit } from './auditService.js';
import AppError from '../utils/AppError.js';

const isVisitor = (record) => Boolean(record.isVisitor);
const inputObject = (record) => {
  const source = record?.inputs;
  const out = {};
  for (const key of OVERTIME_KEYS) out[key] = Number(source?.get?.(key) ?? source?.[key] ?? 0);
  return out;
};

export function serializeRecord(record) {
  if (!record) return null;
  const doc = record.toObject ? record.toObject() : record;
  const inputs = inputObject(doc);
  return {
    ...doc,
    id: String(doc._id),
    employeeId: doc.employee?._id || doc.employee,
    employeeName: doc.employeeNameSnapshot || doc.employee?.fullName || '',
    salarySnapshot: Number(doc.salarySnapshot || 0),
    departmentId: doc.department?._id || doc.department,
    departmentName: doc.department?.name || '',
    homeDepartmentId: doc.homeDepartment?._id || doc.homeDepartment,
    homeDepartmentName: doc.homeDepartment?.name || '',
    year: Number(doc.ethiopianYear), month: Number(doc.ethiopianMonth),
    ...inputs,
    inputs,
    actualHours: Number(doc.actualHours || 0), weightedHours: Number(doc.weightedHours || 0),
    onCallWeightedHours: Number(doc.onCallWeightedHours || 0), hourlyRate: Number(doc.hourlyRate || 0),
    totalPayment: Number(doc.totalPayment || 0), submissionCount: Number(doc.submissionCount || 0),
    status: doc.status, isVisitor: Boolean(doc.isVisitor)
  };
}

async function activePeriodHolidays(year, month) {
  return Holiday.find({ ethiopianYear: year, ethiopianMonth: month, status: 'ACTIVE' }).lean();
}

async function assertHolidayCounts(inputs, year, month) {
  const holidays = await activePeriodHolidays(year, month);
  const count = registeredHolidayCount(holidays);
  for (const key of ['HolidayDay', 'HolidayNight', 'HolidayDayOnCall', 'HolidayNightOnCall']) {
    if (inputs[key] > count) {
      throw new AppError(count
        ? `Holiday entries cannot exceed the ${count} holiday(s) registered for this month.`
        : 'No holidays are registered for this month. Ask the administrator to add the holiday before entering holiday duty.');
    }
  }
  return holidays;
}

async function calculateMonthlyCap(department, year, month, inputs, existingRecord = null) {
  const holidays = await activePeriodHolidays(year, month);
  const limit = monthlyDepartmentLimit(year, month, holidays, department.coverageEmployees);
  const query = {
    department: department._id, ethiopianYear: year, ethiopianMonth: month,
    isVisitor: false, status: { $ne: 'REJECTED' }
  };
  if (existingRecord) query._id = { $ne: existingRecord._id };
  const otherRecords = await OvertimeRecord.find(query).select('actualHours').lean();
  const usedHours = otherRecords.reduce((sum, row) => sum + Number(row.actualHours || 0), 0);
  const projected = usedHours + inputs.actualHours;
  return { ...limit, usedHours, projected, exceeds: projected > limit.departmentLimit + 0.000001 };
}

export async function getDepartmentEntryContext(user, year, month) {
  year = Number(year); month = Number(month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  const department = await Department.findOne({ _id: user.department, status: 'ACTIVE' }).lean();
  if (!department) throw new AppError('Department is not active.', 403);
  const [employees, holidays, allRecords, bulkSetting, visitorDepartments] = await Promise.all([
    Employee.find({ department: department._id, status: 'ACTIVE' }).sort({ fullName: 1 }).lean(),
    activePeriodHolidays(year, month),
    OvertimeRecord.find({ ethiopianYear: year, ethiopianMonth: month, $or: [{ department: department._id }, { homeDepartment: department._id }] })
      .populate('department homeDepartment', 'name').sort({ employeeNameSnapshot: 1 }).lean(),
    (await import('../config/defaultSettings.js')).getSetting('BULK_EXCEL_ENABLED', true),
    user.canAddVisitor ? Department.find({ status: 'ACTIVE', visitorType: 'VISITOR', _id: { $ne: user.department } }).select('name workMode').sort({ name: 1 }).lean() : []
  ]);
  const cap = monthlyDepartmentLimit(year, month, holidays, department.coverageEmployees);
  const own = allRecords.filter((r) => String(r.department?._id || r.department) === String(department._id) && !r.isVisitor && r.status !== 'REJECTED');
  const currentActualHours = own.reduce((sum, r) => sum + Number(r.actualHours || 0), 0);
  return {
    department: { id: department._id, name: department.name, coverage: department.coverageEmployees, workMode: department.workMode },
    workMode: department.workMode,
    employees: employees.map((e) => ({ id: e._id, name: e.fullName, salary: e.monthlySalary })),
    bulkExcelEnabled: Boolean(bulkSetting),
    calendar: {
      year, month, weekendDays: cap.weekendDays, weekdayHolidays: cap.weekdayHolidays,
      holidayCount: registeredHolidayCount(holidays), baselineHours: cap.baselineHours,
      departmentLimit: cap.departmentLimit, currentActualHours,
      remainingHours: Math.max(0, cap.departmentLimit - currentActualHours)
    },
    records: allRecords.filter((r) => Number(r.actualHours) > 0).map(serializeRecord),
    allRecords: allRecords.map(serializeRecord),
    visitorDepartments: visitorDepartments.map((d) => ({ id: d._id, name: d.name, workMode: d.workMode })),
    currentEmployeeId: user.employee ? String(user.employee) : ''
  };
}

export async function previewDepartmentOvertime(user, payload) {
  const year = Number(payload.year), month = Number(payload.month);
  const inputs = normalizeInputs(payload.inputs || {});
  const isVisitorEntry = Boolean(payload.visitingDepartmentId);
  let employee;
  if (isVisitorEntry) {
    if (user.role !== 'DEPARTMENT' || !user.canAddVisitor) throw new AppError('Your account is not permitted to add visitor overtime.', 403);
    const target = await Department.findOne({ _id: payload.visitingDepartmentId, status: 'ACTIVE', visitorType: 'VISITOR' });
    if (!target) throw new AppError('Select an active department configured as Visitor.');
    employee = await Employee.findOne({ _id: payload.employeeId, department: target._id, status: 'ACTIVE' });
  } else {
    employee = await Employee.findOne({ _id: payload.employeeId, department: user.department, status: 'ACTIVE' });
  }
  if (!employee) throw new AppError('Select an active employee from the selected department.');
  const calculation = calculateOvertime(employee.monthlySalary, inputs);
  const [entryDepartment, holidays] = await Promise.all([
    Department.findById(user.department), activePeriodHolidays(year, month)
  ]);
  if (!entryDepartment) throw new AppError('Department not found.');
  if (entryDepartment.workMode === 'DUTY' && hasOnCall(inputs)) throw new AppError('This department is configured for on-duty overtime. On-call fields are not accepted.');
  await assertHolidayCounts(inputs, year, month);
  if (isVisitorEntry) return { employee: { id: employee._id, name: employee.fullName, salary: employee.monthlySalary }, calculation, limit: { projected: calculation.actualHours, maximum: null, exceeds: false, isVisitor: true } };
  const existing = await OvertimeRecord.findOne({ employee: employee._id, department: entryDepartment._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false });
  const cap = await calculateMonthlyCap(entryDepartment, year, month, calculation, existing);
  return { employee: { id: employee._id, name: employee.fullName, salary: employee.monthlySalary }, calculation, limit: cap };
}

export async function submitDepartmentOvertime(user, payload) {
  const year = Number(payload.year), month = Number(payload.month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  const entryDepartment = await Department.findOne({ _id: user.department, status: 'ACTIVE' });
  if (!entryDepartment) throw new AppError('Department is not active.', 403);
  const visitorEntry = payload.isVisitor === true;
  let employee;
  let homeDepartment;
  if (visitorEntry) {
    if (!user.canAddVisitor) throw new AppError('Your account is not permitted to add visitor overtime.', 403);
    homeDepartment = await Department.findOne({ _id: payload.visitingDepartmentId, status: 'ACTIVE', visitorType: 'VISITOR' });
    if (!homeDepartment) throw new AppError('Select an active department configured as Visitor.');
    employee = await Employee.findOne({ _id: payload.employeeId, department: homeDepartment._id, status: 'ACTIVE' });
  } else {
    homeDepartment = entryDepartment;
    employee = await Employee.findOne({ _id: payload.employeeId, department: entryDepartment._id, status: 'ACTIVE' });
  }
  if (!employee) throw new AppError('Employee not found in the selected department.');
  const inputs = normalizeInputs(payload.inputs || {});
  if (entryDepartment.workMode === 'DUTY' && hasOnCall(inputs)) throw new AppError('This department is configured for on-duty overtime. On-call fields are not accepted.');
  const holidays = await assertHolidayCounts(inputs, year, month);
  const calculation = calculateOvertime(employee.monthlySalary, inputs);
  const filter = {
    employee: employee._id, department: entryDepartment._id,
    ethiopianYear: year, ethiopianMonth: month, isVisitor: visitorEntry
  };
  const old = await OvertimeRecord.findOne(filter);
  if (!hasAnyOvertime(inputs) && !old) throw new AppError('Enter at least one overtime day for a new employee record. Zero is allowed only to clear an existing monthly record.');
  if (old?.status === 'APPROVED') throw new AppError('This monthly record is approved and locked. Contact the administrator to correct it.');
  const currentCount = old ? Number(old.submissionCount || 1) : 0;
  if (currentCount >= MAX_SUBMISSIONS) throw new AppError('This employee has already reached the maximum of three submissions for this month.');
  if (!visitorEntry) {
    const cap = await calculateMonthlyCap(entryDepartment, year, month, calculation, old);
    if (cap.exceeds) throw new AppError(`Monthly overtime limit exceeded. Department total would be ${cap.projected.toFixed(2)} hours; maximum is ${cap.departmentLimit.toFixed(2)} hours.`);
  }
  const previous = old ? old.toObject() : null;
  const record = old || new OvertimeRecord(filter);
  Object.assign(record, {
    employee: employee._id, employeeNameSnapshot: employee.fullName, salarySnapshot: employee.monthlySalary,
    department: entryDepartment._id, homeDepartment: homeDepartment._id, enteredBy: user._id,
    createdByUsername: old?.createdByUsername || user.username,
    ethiopianYear: year, ethiopianMonth: month, inputs, actualHours: calculation.actualHours,
    weightedHours: calculation.weightedHours, onCallWeightedHours: calculation.onCallWeightedHours,
    hourlyRate: calculation.hourlyRate, totalPayment: calculation.totalPayment,
    submissionCount: currentCount + 1, status: 'SUBMITTED', isVisitor: visitorEntry,
    rejectionReason: '', approvedBy: null, approvedByUsername: '', approvedAt: null,
    adminNotification: '', notificationAt: null, notificationBy: '', notificationResolved: false
  });
  await record.save();
  await OvertimeHistory.create({ record: record._id, version: record.submissionCount, action: old ? 'UPDATE' : 'CREATE', previousData: previous, newData: record.toObject(), changedBy: user._id, changedByUsername: user.username });
  await Notification.updateOne({ record: record._id }, { $set: { resolved: true } }, { upsert: false });
  await audit(user, visitorEntry ? 'SUBMIT_VISITOR_OVERTIME' : (old ? 'UPDATE_OVERTIME' : 'SUBMIT_OVERTIME'), 'OvertimeRecord', record._id, {
    year, month, employeeId: employee._id, entryDepartmentId: entryDepartment._id,
    homeDepartmentId: homeDepartment._id, submission: record.submissionCount,
    actualHours: calculation.actualHours, payment: calculation.totalPayment
  });
  return { ok: true, record: serializeRecord(record), submissionCount: record.submissionCount };
}

export async function adminInsertOvertime(user, payload) {
  const year = Number(payload.year), month = Number(payload.month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  const department = await Department.findOne({ _id: payload.departmentId, status: 'ACTIVE' });
  const employee = await Employee.findOne({ _id: payload.employeeId, status: 'ACTIVE' });
  if (!department || !employee || String(employee.department) !== String(department._id)) throw new AppError('Select an active employee from the selected department.');
  const inputs = normalizeInputs(payload.inputs || {});
  await assertHolidayCounts(inputs, year, month);
  const calculation = calculateOvertime(employee.monthlySalary, inputs);
  const filter = { employee: employee._id, department: department._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false };
  const old = await OvertimeRecord.findOne(filter);
  if (!hasAnyOvertime(inputs) && !old) throw new AppError('Enter at least one overtime day for a new employee record. Zero is allowed only to clear an existing monthly record.');
  if (old?.status === 'APPROVED') throw new AppError('This employee record is already approved.');
  const cap = await calculateMonthlyCap(department, year, month, calculation, old);
  if (cap.exceeds) throw new AppError(`Department monthly limit exceeded: ${cap.projected.toFixed(2)} / ${cap.departmentLimit.toFixed(2)} hours.`);
  const previous = old ? old.toObject() : null;
  const record = old || new OvertimeRecord(filter);
  Object.assign(record, {
    employee: employee._id, employeeNameSnapshot: employee.fullName, salarySnapshot: employee.monthlySalary,
    department: department._id, homeDepartment: employee.department, enteredBy: user._id,
    createdByUsername: old?.createdByUsername || user.username,
    ethiopianYear: year, ethiopianMonth: month, inputs, actualHours: calculation.actualHours,
    weightedHours: calculation.weightedHours, onCallWeightedHours: calculation.onCallWeightedHours,
    hourlyRate: calculation.hourlyRate, totalPayment: calculation.totalPayment,
    submissionCount: Number(old?.submissionCount || 0) + 1, status: 'APPROVED', isVisitor: false,
    rejectionReason: '', approvedBy: user._id, approvedByUsername: user.username, approvedAt: new Date(),
    adminNotification: '', notificationResolved: true
  });
  await record.save();
  await OvertimeHistory.create({ record: record._id, version: record.submissionCount, action: 'ADMIN_ENTRY', previousData: previous, newData: record.toObject(), changedBy: user._id, changedByUsername: user.username });
  await Notification.updateOne({ record: record._id }, { $set: { resolved: true } });
  await audit(user, 'ADMIN_INSERT_OVERTIME', 'OvertimeRecord', record._id, { employeeId: employee._id, departmentId: department._id, year, month });
  return { ok: true, record: serializeRecord(record) };
}

export async function listOvertimeRecords(user, query = {}) {
  const filter = {};
  if (query.year) filter.ethiopianYear = Number(query.year);
  if (query.month) filter.ethiopianMonth = Number(query.month);
  if (query.status) filter.status = query.status === 'PENDING' ? 'SUBMITTED' : query.status;
  if (user.role === 'DEPARTMENT') {
    filter.$or = [{ department: user.department }, { homeDepartment: user.department, isVisitor: true }];
  } else if (query.departmentId) {
    filter.$or = [{ department: query.departmentId }, { homeDepartment: query.departmentId, isVisitor: true }];
  }
  const docs = await OvertimeRecord.find(filter).populate('department homeDepartment', 'name').sort({ employeeNameSnapshot: 1 }).limit(5000).lean();
  return docs.map(serializeRecord);
}

export async function getRecordHistory(recordId) {
  return OvertimeHistory.find({ record: recordId }).populate('changedBy', 'username').sort({ version: -1 }).lean();
}

export async function reviewOvertimeRecord(user, recordId, decision, reason = '') {
  const record = await OvertimeRecord.findById(recordId);
  if (!record) throw new AppError('Record not found.', 404);
  const status = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
  if (record.status === 'REJECTED' && status === 'APPROVED') throw new AppError('Rejected record must be resubmitted by department user before approval.');
  if (status === 'REJECTED' && !String(reason).trim()) throw new AppError('Enter a rejection reason.');
  const previous = record.toObject();
  record.status = status;
  record.approvedBy = user._id;
  record.approvedByUsername = user.username;
  record.approvedAt = new Date();
  record.rejectionReason = status === 'REJECTED' ? String(reason).trim() : '';
  if (status === 'APPROVED') {
    record.adminNotification = '';
    record.notificationResolved = true;
    await Notification.updateOne({ record: record._id }, { $set: { resolved: true } });
  }
  await record.save();
  await OvertimeHistory.create({ record: record._id, version: record.submissionCount, action: status, previousData: previous, newData: record.toObject(), changedBy: user._id, changedByUsername: user.username });
  await audit(user, status, 'OvertimeRecord', record._id, { reason });
  return serializeRecord(record);
}

export async function returnApprovedToPending(user, recordId) {
  if (!user.isPrimaryAdmin) throw new AppError('Only the primary administrator can return a reviewed record to pending.', 403);
  const record = await OvertimeRecord.findById(recordId);
  if (!record) throw new AppError('Record not found.', 404);
  if (!['APPROVED', 'REJECTED'].includes(record.status)) throw new AppError('Only approved or rejected records can be returned to pending.');
  const previous = record.toObject();
  const previousStatus = record.status;
  record.status = 'SUBMITTED'; record.approvedBy = null; record.approvedByUsername = ''; record.approvedAt = null; record.rejectionReason = '';
  await record.save();
  await OvertimeHistory.create({ record: record._id, version: record.submissionCount, action: `${previousStatus}_TO_PENDING`, previousData: previous, newData: record.toObject(), changedBy: user._id, changedByUsername: user.username });
  await audit(user, `${previousStatus}_TO_PENDING`, 'OvertimeRecord', record._id, {});
  return serializeRecord(record);
}

export async function resetSubmissionCount(user, employeeId, year, month) {
  const record = await OvertimeRecord.findOne({ employee: employeeId, ethiopianYear: Number(year), ethiopianMonth: Number(month) });
  if (!record) throw new AppError('No overtime record exists for this employee and month.', 404);
  if (record.status === 'APPROVED') throw new AppError('Approved records are locked and cannot have their trial count reset.');
  const previous = record.toObject(); record.submissionCount = 0; await record.save();
  await OvertimeHistory.create({ record: record._id, version: 0, action: 'RESET_TRIAL', previousData: previous, newData: record.toObject(), changedBy: user._id, changedByUsername: user.username });
  await audit(user, 'RESET_TRIAL', 'OvertimeRecord', record._id, { employeeId, year, month });
  return { ok: true };
}

export async function getVisitorAccess(user) {
  if (!user.canAddVisitor || user.role !== 'DEPARTMENT') return { enabled: false, departments: [] };
  const departments = await Department.find({ status: 'ACTIVE', visitorType: 'VISITOR', _id: { $ne: user.department } }).sort({ name: 1 }).lean();
  const options = await Promise.all(departments.map(async (department) => ({
    id: department._id, name: department.name, workMode: department.workMode,
    employees: await Employee.find({ department: department._id, status: 'ACTIVE' }).select('fullName monthlySalary').sort({ fullName: 1 }).lean()
  })));
  return { enabled: true, departments: options.map((d) => ({ ...d, employees: d.employees.map((e) => ({ id: e._id, name: e.fullName, salary: e.monthlySalary })) })) };
}
