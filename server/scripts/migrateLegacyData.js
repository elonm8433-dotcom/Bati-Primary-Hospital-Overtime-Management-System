import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { connectDatabase } from '../config/database.js';
import { ensureDefaultSettings, setSetting } from '../config/defaultSettings.js';
import { hashPassword } from '../services/passwordService.js';
import {
  Department, Employee, User, OvertimeRecord, OvertimeHistory, Holiday,
  SignCheck, Notification, AuditLog, SystemSetting
} from '../models/index.js';
import { OVERTIME_KEYS } from '../../shared/constants/overtime.js';
import { isValidEthiopianDate, isValidEthiopianMonth } from '../../shared/calculations/ethiopianCalendar.js';

const inputFile = process.argv[2];
if (!inputFile) {
  console.error('Usage: npm run migrate:legacy -- "C:\\path\\to\\Google_Sheets_Export.xlsx"');
  process.exit(2);
}

const report = {
  source: path.resolve(inputFile), startedAt: new Date().toISOString(),
  sheets: {}, warnings: [
    'This import expects an XLSX workbook exported from the Version 14 Google Sheets database, with original worksheet names and header rows.',
    'Legacy passwords are not imported as usable credentials. Imported accounts are created INACTIVE and require an administrator password reset.',
    'MonthlyReports, PrintReport and All Employee Payment are derived report sheets and are rebuilt from canonical records when reports are requested.'
  ]
};
const counters = {};
const idMaps = { departments: new Map(), employees: new Map(), users: new Map(), records: new Map() };
const usernameMap = new Map();
const rowValue = (row, key, fallback = '') => row?.[key] ?? fallback;
const clean = (value) => String(value ?? '').trim();
const num = (value, fallback = 0) => {
  if (value === '' || value == null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const yes = (value) => value === true || ['true', 'yes', '1', 'active'].includes(String(value).toLowerCase());
const status = (value) => String(value || '').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
const parseMixed = (value) => {
  if (value === '' || value == null) return null;
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
};
const dateValue = (value) => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

function rowsFromSheet(workbook, sheetName) {
  const worksheet = workbook.getWorksheet(sheetName);
  if (!worksheet) return [];
  const headers = worksheet.getRow(1).values.slice(1).map((x) => clean(x));
  const rows = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = row.values.slice(1);
    const item = {};
    headers.forEach((header, index) => { if (header) item[header] = values[index]; });
    if (Object.values(item).some((v) => v !== undefined && v !== null && v !== '')) rows.push(item);
  });
  return rows;
}

async function importRows(sheet, rows, handler) {
  const result = { read: rows.length, imported: 0, skipped: 0, invalid: 0, errors: [] };
  for (let i = 0; i < rows.length; i += 1) {
    try {
      const outcome = await handler(rows[i], i + 2);
      if (outcome === 'skip') result.skipped += 1;
      else result.imported += 1;
    } catch (error) {
      result.invalid += 1;
      result.errors.push(`Row ${i + 2}: ${error.message}`);
    }
  }
  counters[sheet] = result;
  report.sheets[sheet] = result;
}

await connectDatabase();
await ensureDefaultSettings();
const bootstrapAdmin = await User.findOne({ role: 'ADMIN', status: 'ACTIVE' });
if (!bootstrapAdmin) {
  console.error('Create the first administrator using the app setup screen before running this migration. No records were imported.');
  process.exit(2);
}

const workbook = new ExcelJS.Workbook();
try { await workbook.xlsx.readFile(inputFile); }
catch (error) { console.error(`Unable to read the XLSX workbook: ${error.message}`); process.exit(2); }
for (const sheetName of ['Departments', 'Employees', 'Users', 'OvertimeRecords', 'OvertimeHistory', 'HolidayCalendar', 'SignChecks', 'AuditLog', 'SystemSettings']) {
  report.sheets[sheetName] = { read: workbook.getWorksheet(sheetName)?.rowCount ? workbook.getWorksheet(sheetName).rowCount - 1 : 0, imported: 0, skipped: 0, invalid: 0, errors: [] };
}

const departmentRows = rowsFromSheet(workbook, 'Departments');
await importRows('Departments', departmentRows, async (row) => {
  const legacyId = clean(row.DepartmentID), name = clean(row.DepartmentName);
  if (!legacyId || !name) throw new Error('DepartmentID or DepartmentName is blank.');
  let department = await Department.findOne({ legacyId });
  if (!department) department = await Department.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  const values = {
    name, coverageEmployees: Math.max(1, Math.floor(num(row.CoverageEmployees, 1))), status: status(row.Status),
    workMode: String(row.WorkMode || 'ONCALL').toUpperCase() === 'DUTY' ? 'DUTY' : 'ONCALL',
    visitorType: String(row.VisitorType || 'STATIC').toUpperCase() === 'VISITOR' ? 'VISITOR' : 'STATIC', legacyId
  };
  if (department) Object.assign(department, values); else department = new Department(values);
  await department.save(); idMaps.departments.set(legacyId, department._id);
});

const employeeRows = rowsFromSheet(workbook, 'Employees');
await importRows('Employees', employeeRows, async (row) => {
  const legacyId = clean(row.EmployeeID), departmentId = idMaps.departments.get(clean(row.DepartmentID));
  if (!legacyId || !departmentId || !clean(row.FullName) || num(row.MonthlySalary) <= 0) throw new Error('Employee ID, known department, name and positive monthly salary are required.');
  let employee = await Employee.findOne({ legacyId });
  const values = { legacyId, department: departmentId, fullName: clean(row.FullName), monthlySalary: num(row.MonthlySalary), status: status(row.Status) };
  if (employee) Object.assign(employee, values); else employee = new Employee(values);
  await employee.save(); idMaps.employees.set(legacyId, employee._id);
});

const userRows = rowsFromSheet(workbook, 'Users');
await importRows('Users', userRows, async (row) => {
  const legacyId = clean(row.UserID), username = clean(row.Username).toLowerCase();
  if (!legacyId || !username) throw new Error('UserID or username is blank.');
  const role = ['ADMIN', 'REVIEWER', 'DEPARTMENT'].includes(String(row.Role).toUpperCase()) ? String(row.Role).toUpperCase() : 'DEPARTMENT';
  const department = idMaps.departments.get(clean(row.DepartmentID)) || null;
  const employee = idMaps.employees.get(clean(row.EmployeeID)) || null;
  if (role === 'DEPARTMENT' && !department) throw new Error('Department account references an unimported department.');
  if (role === 'DEPARTMENT' && employee) {
    const employeeDoc = await Employee.findById(employee);
    if (!employeeDoc || String(employeeDoc.department) !== String(department)) throw new Error('Linked employee does not belong to the referenced department.');
  }
  let user = await User.findOne({ legacyId });
  if (!user) user = await User.findOne({ username });
  if (!user) user = new User({ username, passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')), legacyId });
  user.username = username;
  user.role = role;
  user.department = role === 'DEPARTMENT' ? department : null;
  user.employee = role === 'DEPARTMENT' ? employee : null;
  user.status = 'INACTIVE';
  user.mustChangePassword = true;
  user.canAddVisitor = role === 'DEPARTMENT' && yes(row.CanAddVisitor);
  if (!user.legacyId) user.legacyId = legacyId;
  await user.save();
  idMaps.users.set(legacyId, user._id); usernameMap.set(username, user._id);
});

const holidayRows = rowsFromSheet(workbook, 'HolidayCalendar');
await importRows('HolidayCalendar', holidayRows, async (row) => {
  const year = num(row.EthiopianYear), month = num(row.EthiopianMonth), day = num(row.EthiopianDay), name = clean(row.HolidayName);
  if (!isValidEthiopianDate(year, month, day) || !name) throw new Error('Invalid Ethiopian holiday date or empty name.');
  const holiday = await Holiday.findOneAndUpdate(
    { ethiopianYear: year, ethiopianMonth: month, ethiopianDay: day },
    { $set: { name, type: clean(row.HolidayType) || 'PUBLIC', status: status(row.Status) } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return holiday;
});

const overtimeRows = rowsFromSheet(workbook, 'OvertimeRecords');
await importRows('OvertimeRecords', overtimeRows, async (row) => {
  const legacyId = clean(row.RecordID), employeeId = idMaps.employees.get(clean(row.EmployeeID));
  const departmentId = idMaps.departments.get(clean(row.DepartmentID));
  const employee = employeeId ? await Employee.findById(employeeId) : null;
  const department = departmentId ? await Department.findById(departmentId) : null;
  const year = num(row.EthiopianYear), month = num(row.EthiopianMonth);
  if (!legacyId || !employee || !department || !isValidEthiopianMonth(year, month)) throw new Error('RecordID, mapped employee/department and valid Ethiopian period are required.');
  const homeDepartment = idMaps.departments.get(clean(row.HomeDepartmentID)) || employee.department;
  let enteredBy = idMaps.users.get(clean(row.CreatedBy)) || bootstrapAdmin._id;
  const inputs = Object.fromEntries(OVERTIME_KEYS.map((key) => [key, num(row[key])]));
  const recordFields = {
    employee: employee._id, employeeNameSnapshot: clean(row.EmployeeName) || employee.fullName,
    salarySnapshot: num(row.SalarySnapshot, employee.monthlySalary), department: department._id,
    homeDepartment, enteredBy, createdByUsername: clean(row.CreatedBy) || bootstrapAdmin.username,
    ethiopianYear: year, ethiopianMonth: month, inputs,
    actualHours: num(row.ActualHours), weightedHours: num(row.WeightedHours),
    onCallWeightedHours: num(row.OnCallWeightedHours), hourlyRate: num(row.HourlyRate),
    totalPayment: num(row.TotalPayment), submissionCount: Math.min(3, Math.max(0, Math.floor(num(row.SubmissionCount, 1)))),
    status: ['APPROVED', 'REJECTED'].includes(String(row.Status).toUpperCase()) ? String(row.Status).toUpperCase() : 'SUBMITTED',
    isVisitor: yes(row.IsVisitor), rejectionReason: clean(row.RejectionReason),
    adminNotification: clean(row.AdminNotification), notificationResolved: yes(row.NotificationResolved),
    notificationAt: dateValue(row.NotificationAt), notificationBy: clean(row.NotificationBy), approvedBy: idMaps.users.get(clean(row.ApprovedBy)) || null,
    approvedByUsername: clean(row.ApprovedBy), approvedAt: dateValue(row.ApprovedAt), legacyId
  };
  const filter = { legacyId };
  const record = await OvertimeRecord.findOneAndUpdate(filter, { $set: recordFields }, { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true });
  idMaps.records.set(legacyId, record._id);
  return record;
});

const historyRows = rowsFromSheet(workbook, 'OvertimeHistory');
await importRows('OvertimeHistory', historyRows, async (row) => {
  const recordId = idMaps.records.get(clean(row.RecordID));
  if (!recordId) throw new Error(`History references missing record ${clean(row.RecordID)}.`);
  const changedBy = usernameMap.get(clean(row.ChangedBy).toLowerCase()) || bootstrapAdmin._id;
  const version = Math.max(1, Math.floor(num(row.Version, 1)));
  await OvertimeHistory.findOneAndUpdate(
    { record: recordId, version },
    { $set: { action: clean(row.Action) || 'LEGACY_IMPORT', previousData: parseMixed(row.PreviousData), newData: parseMixed(row.NewData), changedBy, changedByUsername: clean(row.ChangedBy) || bootstrapAdmin.username } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
});

const signRows = rowsFromSheet(workbook, 'SignChecks');
await importRows('SignChecks', signRows, async (row) => {
  const department = idMaps.departments.get(clean(row.DepartmentID));
  const employee = idMaps.employees.get(clean(row.EmployeeID));
  if (!department || !employee) throw new Error('Sign Check references an unimported department or employee.');
  const signedInputs = Object.fromEntries(OVERTIME_KEYS.map((key) => [key, num(row[key])]));
  const checkedBy = usernameMap.get(clean(row.CheckedBy).toLowerCase()) || bootstrapAdmin._id;
  await SignCheck.findOneAndUpdate(
    { department, employee, ethiopianYear: num(row.EthiopianYear), ethiopianMonth: num(row.EthiopianMonth) },
    { $set: { department, employee, employeeName: clean(row.EmployeeName), signedInputs, checkedBy, checkedByUsername: clean(row.CheckedBy) || bootstrapAdmin.username, result: parseMixed(row.ResultJSON) || {} } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
});

// Recreate the current unresolved Sign Check correction notice from the canonical overtime row.
const recordsWithNotifications = await OvertimeRecord.find({ adminNotification: { $ne: '' }, notificationResolved: false });
let createdNotifications = 0;
for (const record of recordsWithNotifications) {
  const existing = await Notification.findOne({ record: record._id });
  if (existing) continue;
  await Notification.create({
    record: record._id, department: record.department, employee: record.employee,
    ethiopianYear: record.ethiopianYear, ethiopianMonth: record.ethiopianMonth,
    message: record.adminNotification, sentBy: bootstrapAdmin._id,
    sentByUsername: record.notificationBy || bootstrapAdmin.username, resolved: false
  });
  createdNotifications += 1;
}

const auditRows = rowsFromSheet(workbook, 'AuditLog');
await importRows('AuditLog', auditRows, async (row) => {
  const actorUsername = clean(row.ActorUsername) || 'LEGACY';
  await AuditLog.create({
    actor: usernameMap.get(actorUsername.toLowerCase()) || null,
    actorUsername, action: clean(row.Action) || 'LEGACY_IMPORT',
    entity: clean(row.Entity) || 'Legacy', entityId: clean(row.EntityID),
    details: parseMixed(row.Details) || {}, createdAt: dateValue(row.Timestamp) || new Date()
  });
});

const settingRows = rowsFromSheet(workbook, 'SystemSettings');
for (const row of settingRows) {
  const key = clean(row.SettingName).toUpperCase();
  if (!key) continue;
  let value = row.SettingValue;
  if (String(value).toLowerCase() === 'true') value = true;
  else if (String(value).toLowerCase() === 'false') value = false;
  await SystemSetting.findOneAndUpdate({ key }, { $set: { key, value, description: clean(row.Description), updatedBy: bootstrapAdmin._id } }, { upsert: true, new: true });
}
if (settingRows.length) {
  const bulk = settingRows.find((row) => clean(row.SettingName).toUpperCase() === 'BULK_EXCEL_ENABLED');
  if (bulk) await setSetting('BULK_EXCEL_ENABLED', yes(bulk.SettingValue), bootstrapAdmin._id, 'Imported from Version 14 SystemSettings');
}

report.notificationsRecreated = createdNotifications;
report.completedAt = new Date().toISOString();
report.totals = Object.fromEntries(Object.entries(counters).map(([name, c]) => [name, { imported: c.imported, skipped: c.skipped, invalid: c.invalid }]));
const outputPath = path.resolve(path.dirname(inputFile), 'bati-legacy-migration-report.json');
await fs.writeFile(outputPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ reportPath: outputPath, sheets: report.sheets, warnings: report.warnings }, null, 2));
process.exit(0);
