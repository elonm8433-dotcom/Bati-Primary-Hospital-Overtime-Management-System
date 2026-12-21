import ExcelJS from 'exceljs';
import { Department, Employee, Holiday, OvertimeRecord, OvertimeHistory, SystemSetting } from '../models/index.js';
import { calculateOvertime, normalizeInputs, hasOnCall } from '../../shared/calculations/overtime.js';
import { monthlyDepartmentLimit, registeredHolidayCount } from '../../shared/calculations/ethiopianCalendar.js';
import { OVERTIME_KEYS, MAX_SUBMISSIONS } from '../../shared/constants/overtime.js';
import { audit } from './auditService.js';
import AppError from '../utils/AppError.js';

const toNumber = (value) => value === '' || value == null ? 0 : Number(value);
const clean = (value) => String(value ?? '').trim();

async function parseWorkbook(buffer, adminTemplate = false) {
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(buffer); }
  catch { throw new AppError('The uploaded file is not a valid Excel workbook (.xlsx).'); }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new AppError('The Excel file does not contain a worksheet.');
  const rows = sheet.getSheetValues();
  const headerRowIndex = rows.findIndex((row) => {
    const first = clean(row?.[1]);
    const second = clean(row?.[2]);
    return adminTemplate ? first === 'No' && second === 'Employee ID' : first === 'No' && second === 'Employee Name';
  });
  if (headerRowIndex < 0) throw new AppError('Invalid Bati Hospital overtime template. Download a fresh template for the selected department.');
  const headerRow = rows[headerRowIndex] || [];
  const index = new Map();
  headerRow.forEach((value, i) => { if (value != null) index.set(clean(value), i); });
  const get = (row, key) => row[index.get(key)];
  const overtimeKeys = OVERTIME_KEYS.filter((key) => index.has(key));
  if (!overtimeKeys.length) throw new AppError('No overtime category columns were found in the workbook.');
  const parsed = [];
  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] || [];
    if (!row.some((v) => v !== undefined && v !== null && v !== '')) continue;
    const employeeId = clean(get(row, 'Employee ID'));
    const name = clean(get(row, 'Employee Name'));
    if (!employeeId && !name) continue;
    const inputs = {};
    for (const key of OVERTIME_KEYS) inputs[key] = overtimeKeys.includes(key) ? toNumber(get(row, key)) : 0;
    parsed.push({
      line: rowIndex + 1,
      employeeId,
      name,
      salary: toNumber(get(row, 'Monthly Salary')),
      inputs
    });
  }
  if (!parsed.length) throw new AppError('No employee rows were found in the Excel template.');
  return parsed;
}

export async function importOvertimeWorkbook({ user, buffer, year, month, departmentId = '', admin = false }) {
  year = Number(year); month = Number(month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  if (!admin) {
    const setting = await SystemSetting.findOne({ key: 'BULK_EXCEL_ENABLED' }).lean();
    if (setting && setting.value === false) throw new AppError('Excel upload is currently disabled by the administrator.');
  }
  const targetDepartmentId = admin ? departmentId : user.department;
  const department = await Department.findOne({ _id: targetDepartmentId, status: 'ACTIVE' });
  if (!department) throw new AppError('Select an active department.');
  const [employees, holidays, oldRecords, parsedRows] = await Promise.all([
    Employee.find({ department: department._id, status: 'ACTIVE' }).lean(),
    Holiday.find({ ethiopianYear: year, ethiopianMonth: month, status: 'ACTIVE' }).lean(),
    OvertimeRecord.find({ department: department._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false }),
    parseWorkbook(buffer, admin)
  ]);
  const employeeById = new Map(employees.map((employee) => [String(employee._id), employee]));
  const oldByEmployee = new Map(oldRecords.map((record) => [String(record.employee), record]));
  const holidayCount = registeredHolidayCount(holidays);
  const seen = new Set();
  const prepared = [];
  const errors = [];
  const approvedRejected = [];

  for (const row of parsedRows) {
    const employee = employeeById.get(row.employeeId);
    if (!employee) { errors.push(`Row ${row.line}: employee ID is not an active employee in the selected department.`); continue; }
    if (seen.has(row.employeeId)) { errors.push(`Row ${row.line}: duplicate employee row.`); continue; }
    seen.add(row.employeeId);
    const old = oldByEmployee.get(row.employeeId) || null;
    if (old?.status === 'APPROVED') {
      approvedRejected.push(`Row ${row.line}: ${employee.fullName} — REJECTED: data already approved; this employee was not uploaded.`);
      continue;
    }
    if (row.name !== employee.fullName) errors.push(`Row ${row.line}: employee name differs from the registered name. Contact the administrator for name changes.`);
    if (!Number.isFinite(row.salary) || Math.abs(row.salary - employee.monthlySalary) > 0.001) errors.push(`Row ${row.line}: salary differs from the registered salary. Contact the administrator for salary changes.`);
    let inputs;
    try { inputs = normalizeInputs(row.inputs); }
    catch (error) { errors.push(`Row ${row.line}: ${error.message}`); continue; }
    if (!admin && department.workMode === 'DUTY' && hasOnCall(inputs)) {
      errors.push(`Row ${row.line}: on-call fields are disabled for this on-duty department.`); continue;
    }
    // Keep zero-value rows: an employee with no overtime is still part of this month's upload and receives a submission record.
    const submissionCount = Number(old?.submissionCount || 0);
    if (submissionCount >= MAX_SUBMISSIONS) { errors.push(`Row ${row.line}: the employee has already used all three submissions. Ask the administrator to reset the trial count.`); continue; }
    const invalidHoliday = ['HolidayDay', 'HolidayNight', 'HolidayDayOnCall', 'HolidayNightOnCall'].some((key) => inputs[key] > holidayCount);
    if (invalidHoliday) { errors.push(`Row ${row.line}: holiday days exceed the ${holidayCount} holiday(s) registered for this month.`); continue; }
    const calculation = calculateOvertime(employee.monthlySalary, inputs);
    prepared.push({ employee, old, inputs, calculation, submissionCount });
  }

  if (errors.length) {
    const allIssues = [...errors, ...approvedRejected];
    throw new AppError(
      `The Excel file was rejected. Correct the invalid rows and upload again:\n${allIssues.join('\n')}`,
      422,
      { errors, approvedRejected }
    );
  }
  if (!prepared.length && !approvedRejected.length) throw new AppError('No valid employee overtime rows were found.');

  const proposedIds = new Set(prepared.map((item) => String(item.employee._id)));
  const otherHours = oldRecords
    .filter((record) => record.status !== 'REJECTED' && !proposedIds.has(String(record.employee)))
    .reduce((sum, record) => sum + Number(record.actualHours || 0), 0);
  const proposedHours = prepared.reduce((sum, item) => sum + item.calculation.actualHours, 0);
  const cap = monthlyDepartmentLimit(year, month, holidays, department.coverageEmployees);
  const totalHours = otherHours + proposedHours;
  if (proposedHours > 0 && totalHours > cap.departmentLimit + 0.000001) {
    throw new AppError(`The entire Excel file was rejected because the department monthly limit would be exceeded (${totalHours.toFixed(2)} / ${cap.departmentLimit.toFixed(2)} hours).`);
  }

  // All workbook validation is complete before any database write begins.
  const now = new Date();
  const operations = prepared.map((item) => {
    const { employee, old, inputs, calculation, submissionCount } = item;
    const filter = { employee: employee._id, department: department._id, ethiopianYear: year, ethiopianMonth: month, isVisitor: false };
    const newFields = {
      employee: employee._id, employeeNameSnapshot: employee.fullName, salarySnapshot: employee.monthlySalary,
      department: department._id, homeDepartment: employee.department, enteredBy: user._id,
      createdByUsername: old?.createdByUsername || user.username,
      ethiopianYear: year, ethiopianMonth: month, inputs,
      actualHours: calculation.actualHours, weightedHours: calculation.weightedHours,
      onCallWeightedHours: calculation.onCallWeightedHours, hourlyRate: calculation.hourlyRate,
      totalPayment: calculation.totalPayment, submissionCount: submissionCount + 1,
      status: admin ? 'APPROVED' : 'SUBMITTED', isVisitor: false,
      rejectionReason: '', approvedBy: admin ? user._id : null,
      approvedByUsername: admin ? user.username : '', approvedAt: admin ? now : null,
      adminNotification: '', notificationAt: null, notificationBy: '', notificationResolved: Boolean(admin),
      updatedAt: now
    };
    return { filter, newFields, old, employee };
  });

  if (operations.length) await OvertimeRecord.bulkWrite(operations.map(({ filter, newFields }) => ({
    updateOne: { filter, update: { $set: newFields, $setOnInsert: { createdAt: now } }, upsert: true }
  })), { ordered: true });

  const savedRecords = prepared.length ? await OvertimeRecord.find({
    department: department._id, ethiopianYear: year, ethiopianMonth: month,
    employee: { $in: prepared.map((x) => x.employee._id) }, isVisitor: false
  }) : [];
  const recordByEmployee = new Map(savedRecords.map((record) => [String(record.employee), record]));
  const historyItems = operations.map(({ old, employee, newFields }) => {
    const saved = recordByEmployee.get(String(employee._id));
    return {
      record: saved._id, version: newFields.submissionCount,
      action: admin ? (old ? 'ADMIN_BULK_UPDATE' : 'ADMIN_BULK_CREATE') : (old ? 'BULK_UPDATE' : 'BULK_CREATE'),
      previousData: old ? old.toObject() : null, newData: saved.toObject(),
      changedBy: user._id, changedByUsername: user.username
    };
  });
  if (historyItems.length) await OvertimeHistory.insertMany(historyItems);
  await audit(user, admin ? 'ADMIN_BULK_IMPORT' : 'BULK_EXCEL_IMPORT', 'OvertimeRecord', department._id, { year, month, employees: prepared.length, approvedSkipped: approvedRejected.length, totalHours });
  return {
    ok: true,
    imported: prepared.length,
    acceptedCount: prepared.length,
    totalEmployeeRows: parsedRows.length,
    rejectedCount: approvedRejected.length,
    rejected: approvedRejected,
    allApproved: prepared.length === 0 && approvedRejected.length > 0,
    totalHours,
    departmentLimit: cap.departmentLimit,
    status: admin ? 'APPROVED' : 'SUBMITTED'
  };
}

export async function createOvertimeTemplateBuffer(department, employees, year, month, admin = false) {
  const { createDepartmentTemplateXlsx } = await import('./exportService.js');
  return createDepartmentTemplateXlsx(department, employees, year, month, admin);
}
