import mongoose from 'mongoose';
import { Department, Employee, User, OvertimeRecord, OvertimeHistory, Holiday, OvertimeHistory as History, Notification, SignCheck } from '../models/index.js';
import { getSetting, setSetting } from '../config/defaultSettings.js';
import { hashPassword, validatePassword } from '../services/passwordService.js';
import { audit } from '../services/auditService.js';
import { monthlyDepartmentLimit, isValidEthiopianDate } from '../../shared/calculations/ethiopianCalendar.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';

const bool = (value) => value === true || String(value).toLowerCase() === 'true';
const isPrimary = (user) => Boolean(user.isPrimaryAdmin);

export const getDashboard = asyncHandler(async (req, res) => {
  const [departments, employees, users, records, bulkExcelEnabled, pdfDownloadEnabled, calendarEntryEnabled, secondaryAdminSettingsEnabled] = await Promise.all([
    Department.find().sort({ name: 1 }).lean(),
    Employee.find().populate('department', 'name').sort({ fullName: 1 }).lean(),
    User.find().populate('department', 'name').select('-passwordHash').sort({ username: 1 }).lean(),
    OvertimeRecord.find().populate('department homeDepartment', 'name').sort({ updatedAt: -1 }).limit(5000).lean(),
    getSetting('BULK_EXCEL_ENABLED', true),
    getSetting('PDF_DOWNLOAD_ENABLED', true),
    getSetting('CALENDAR_ENTRY_ENABLED', false),
    getSetting('SECONDARY_ADMIN_SETTINGS_ENABLED', false)
  ]);
  const active = (rows) => rows.filter((x) => x.status === 'ACTIVE').length;
  const pending = records.filter((r) => r.status === 'SUBMITTED');
  const approved = records.filter((r) => r.status === 'APPROVED');
  const rejected = records.filter((r) => r.status === 'REJECTED');
  const nonRejected = records.filter((r) => r.status !== 'REJECTED');
  res.json({ success: true, data: {
    departments: departments.map((d) => ({ ...d, employeeCount: employees.filter((e) => String(e.department?._id || e.department) === String(d._id) && e.status === 'ACTIVE').length, userCount: users.filter((u) => String(u.department?._id || u.department) === String(d._id) && u.status === 'ACTIVE').length })),
    employees, users: users.map((u) => ({ ...u, isPrimaryAdmin: isPrimary(u), isCurrentUser: String(u._id) === String(req.user._id) })),
    summary: {
      departments: active(departments), inactiveDepartments: departments.length - active(departments),
      employees: active(employees), inactiveEmployees: employees.length - active(employees),
      users: active(users), inactiveUsers: users.length - active(users), records: records.length,
      pending: pending.length, approved: approved.length, rejected: rejected.length,
      totalPayment: nonRejected.reduce((s, r) => s + r.totalPayment, 0),
      pendingPayment: pending.reduce((s, r) => s + r.totalPayment, 0),
      approvedPayment: approved.reduce((s, r) => s + r.totalPayment, 0)
    },
    bulkExcelEnabled: bool(bulkExcelEnabled), pdfDownloadEnabled: bool(pdfDownloadEnabled), calendarEntryEnabled: bool(calendarEntryEnabled), secondaryAdminSettingsEnabled: bool(secondaryAdminSettingsEnabled), canAccessSystemSettings: Boolean(req.user.isPrimaryAdmin || secondaryAdminSettingsEnabled), isPrimaryAdmin: req.user.isPrimaryAdmin,
    recentRecords: records.slice(0, 8).map((r) => ({ ...r, departmentName: r.department?.name || '', homeDepartmentName: r.homeDepartment?.name || '' }))
  } });
});

export const listDepartments = asyncHandler(async (req, res) => {
  const departments = await Department.find().sort({ name: 1 }).lean();
  res.json({ success: true, departments });
});

// Primary-admin-only archive. Month logs are derived from real records, so an
// empty month is never created and deleting a log removes it from all reports.
function requirePrimaryAdmin(req) {
  if (!req.user?.isPrimaryAdmin) throw new AppError('Only the primary administrator can access the Data Sheet.', 403);
}

export const listDataSheets = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const grouped = await OvertimeRecord.aggregate([
    { $group: {
      _id: { year: '$ethiopianYear', month: '$ethiopianMonth' },
      recordCount: { $sum: 1 },
      departmentIds: { $addToSet: '$department' },
      employeeIds: { $addToSet: '$employee' }
    } },
    { $sort: { '_id.year': -1, '_id.month': 1 } }
  ]);
  const years = new Map();
  for (const item of grouped) {
    const year = Number(item._id.year);
    if (!years.has(year)) years.set(year, { year, recordCount: 0, months: [] });
    const sheet = years.get(year);
    sheet.recordCount += item.recordCount;
    sheet.months.push({ month: Number(item._id.month), recordCount: item.recordCount,
      departmentCount: item.departmentIds.length, employeeCount: item.employeeIds.filter(Boolean).length });
  }
  res.json({ success: true, sheets: [...years.values()] });
});

export const getDataSheetMonth = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.params.year); const month = Number(req.params.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Invalid Ethiopian year or month.');
  const records = await OvertimeRecord.find({ ethiopianYear: year, ethiopianMonth: month })
    .populate('department', 'name').populate('homeDepartment', 'name')
    .sort({ 'department.name': 1, employeeNameSnapshot: 1 }).lean();
  if (!records.length) throw new AppError('This monthly data log does not exist or has already been deleted.', 404);
  res.json({ success: true, year, month, records });
});


export const searchDataSheets = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.query.year);
  const month = req.query.month === '' || req.query.month == null ? null : Number(req.query.month);
  const departmentId = String(req.query.departmentId || '').trim();
  const employeeId = String(req.query.employeeId || '').trim();
  if (!Number.isInteger(year) || year < 1900) throw new AppError('Select a valid Ethiopian year.');
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 13)) throw new AppError('Select a valid Ethiopian month.');
  if (departmentId && !mongoose.isValidObjectId(departmentId)) throw new AppError('Invalid department selection.');
  if (employeeId && !mongoose.isValidObjectId(employeeId)) throw new AppError('Invalid employee selection.');
  const filter = { ethiopianYear: year };
  if (month !== null) filter.ethiopianMonth = month;
  if (departmentId) filter.department = departmentId;
  if (employeeId) filter.employee = employeeId;
  if (employeeId && !departmentId) throw new AppError('Choose the employee department before searching for an employee.');
  const records = await OvertimeRecord.find(filter).populate('department homeDepartment', 'name').sort({ ethiopianMonth: 1, 'department.name': 1, employeeNameSnapshot: 1 }).lean();
  res.json({ success: true, year, month, filters: { departmentId, employeeId }, records });
});

async function permanentlyDeleteOvertimeLogs(filter, user, entity, details) {
  const records = await OvertimeRecord.find(filter).select('_id').lean();
  if (!records.length) throw new AppError('No overtime records were found for this data log.', 404);
  const ids = records.map((record) => record._id);
  await Promise.all([
    OvertimeHistory.deleteMany({ record: { $in: ids } }),
    Notification.deleteMany({ record: { $in: ids } }),
    SignCheck.deleteMany({ ethiopianYear: filter.ethiopianYear, ...(filter.ethiopianMonth ? { ethiopianMonth: filter.ethiopianMonth } : {}), ...(filter.department ? { department: filter.department } : {}), ...(filter.employee ? { employee: filter.employee } : {}) })
  ]);
  const result = await OvertimeRecord.deleteMany({ _id: { $in: ids } });
  await audit(user, 'DELETE', entity, '', { ...details, recordsDeleted: result.deletedCount });
  return result.deletedCount;
}

export const deleteDataSheetMonth = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.params.year); const month = Number(req.params.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Invalid Ethiopian year or month.');
  const recordsDeleted = await permanentlyDeleteOvertimeLogs({ ethiopianYear: year, ethiopianMonth: month }, req.user, 'DataSheetMonth', { year, month });
  res.json({ success: true, recordsDeleted, message: `Deleted ${recordsDeleted} overtime record(s) from this monthly data log.` });
});

export const deleteDataSheetDepartment = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.params.year); const month = Number(req.params.month);
  const { departmentId } = req.params;
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 13 || !mongoose.isValidObjectId(departmentId)) throw new AppError('Invalid Ethiopian period or department.');
  const recordsDeleted = await permanentlyDeleteOvertimeLogs({ ethiopianYear: year, ethiopianMonth: month, department: departmentId }, req.user, 'DataSheetDepartment', { year, month, departmentId });
  res.json({ success: true, recordsDeleted, message: `Deleted ${recordsDeleted} overtime record(s) for this department from the selected monthly log.` });
});

export const deleteDataSheetEmployee = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.params.year); const month = Number(req.params.month);
  const { departmentId, employeeId } = req.params;
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 13 || !mongoose.isValidObjectId(departmentId) || !mongoose.isValidObjectId(employeeId)) throw new AppError('Invalid Ethiopian period, department or employee.');
  const recordsDeleted = await permanentlyDeleteOvertimeLogs({ ethiopianYear: year, ethiopianMonth: month, department: departmentId, employee: employeeId }, req.user, 'DataSheetEmployee', { year, month, departmentId, employeeId });
  res.json({ success: true, recordsDeleted, message: `Deleted ${recordsDeleted} overtime record(s) for this employee from the selected department and monthly log. The employee account/profile was not deleted.` });
});

export const deleteDataSheetYear = asyncHandler(async (req, res) => {
  requirePrimaryAdmin(req);
  const year = Number(req.params.year);
  if (!Number.isInteger(year) || year < 1900) throw new AppError('Invalid Ethiopian year.');
  const recordsDeleted = await permanentlyDeleteOvertimeLogs({ ethiopianYear: year }, req.user, 'DataSheetYear', { year });
  res.json({ success: true, recordsDeleted, message: `Deleted the ${year} data sheet and ${recordsDeleted} overtime record(s).` });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const coverageEmployees = Number(req.body.coverageEmployees ?? req.body.coverage);
  if (!name || !Number.isInteger(coverageEmployees) || coverageEmployees < 1) throw new AppError('Department name and coverage employee count are required.');
  const department = await Department.create({ name, coverageEmployees, workMode: req.body.workMode === 'DUTY' ? 'DUTY' : 'ONCALL', visitorType: req.body.visitorType === 'VISITOR' ? 'VISITOR' : 'STATIC', createdBy: req.user.username });
  await audit(req.user, 'CREATE', 'Department', department._id, { name, coverageEmployees, workMode: department.workMode, visitorType: department.visitorType });
  res.status(201).json({ success: true, department });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) throw new AppError('Department not found.', 404);
  const patch = {};
  if (req.body.name !== undefined) patch.name = String(req.body.name).trim();
  if (req.body.coverageEmployees !== undefined || req.body.coverage !== undefined) {
    const n = Number(req.body.coverageEmployees ?? req.body.coverage);
    if (!Number.isInteger(n) || n < 1) throw new AppError('Coverage count must be at least 1.');
    patch.coverageEmployees = n;
  }
  if (req.body.status !== undefined) patch.status = req.body.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
  if (req.body.workMode !== undefined) patch.workMode = req.body.workMode === 'DUTY' ? 'DUTY' : 'ONCALL';
  if (req.body.visitorType !== undefined) patch.visitorType = req.body.visitorType === 'VISITOR' ? 'VISITOR' : 'STATIC';
  Object.assign(department, patch);
  await department.save();
  await audit(req.user, 'UPDATE', 'Department', department._id, patch);
  res.json({ success: true, department });
});

export const deleteDepartment = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) throw new AppError('Department not found.', 404);
  const [employees, users, records] = await Promise.all([
    Employee.exists({ department: department._id }), User.exists({ department: department._id }),
    OvertimeRecord.exists({ $or: [{ department: department._id }, { homeDepartment: department._id }] })
  ]);
  if (employees || users || records) throw new AppError('This department has linked employees, users or overtime history. Deactivate it instead.');
  await department.deleteOne();
  await audit(req.user, 'DELETE', 'Department', department._id, { name: department.name });
  res.json({ success: true });
});

export const listEmployees = asyncHandler(async (req, res) => {
  const query = {};
  if (req.query.departmentId) query.department = req.query.departmentId;
  if (req.query.status) query.status = req.query.status;
  if (req.query.search) query.fullName = { $regex: String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const [employees, total] = await Promise.all([
    Employee.find(query).populate('department', 'name').sort({ fullName: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Employee.countDocuments(query)
  ]);
  res.json({ success: true, employees, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

export const createEmployee = asyncHandler(async (req, res) => {
  const department = await Department.findOne({ _id: req.body.departmentId, status: 'ACTIVE' });
  const fullName = String(req.body.fullName ?? req.body.name ?? '').trim();
  const monthlySalary = Number(req.body.monthlySalary ?? req.body.salary);
  if (!department) throw new AppError('Select an active department.');
  if (!fullName || !Number.isFinite(monthlySalary) || monthlySalary <= 0) throw new AppError('Employee name and positive salary are required.');
  const employee = await Employee.create({ department: department._id, fullName, monthlySalary });
  await audit(req.user, 'CREATE', 'Employee', employee._id, { fullName, departmentId: department._id, monthlySalary });
  res.status(201).json({ success: true, employee });
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw new AppError('Employee not found.', 404);
  const patch = {};
  if (req.body.fullName !== undefined || req.body.name !== undefined) {
    const fullName = String(req.body.fullName ?? req.body.name).trim();
    if (!fullName) throw new AppError('Employee name is required.');
    patch.fullName = fullName;
  }
  if (req.body.monthlySalary !== undefined || req.body.salary !== undefined) {
    const salary = Number(req.body.monthlySalary ?? req.body.salary);
    if (!Number.isFinite(salary) || salary <= 0) throw new AppError('Salary must be positive.');
    patch.monthlySalary = salary;
  }
  if (req.body.departmentId !== undefined) {
    const department = await Department.findOne({ _id: req.body.departmentId, status: 'ACTIVE' });
    if (!department) throw new AppError('Select an active department.');
    patch.department = department._id;
  }
  if (req.body.status !== undefined) patch.status = req.body.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
  Object.assign(employee, patch);
  await employee.save();
  if (patch.department) await User.updateMany({ employee: employee._id }, { $set: { department: patch.department } });
  await audit(req.user, 'UPDATE', 'Employee', employee._id, patch);
  res.json({ success: true, employee });
});

export const deleteEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw new AppError('Employee not found.', 404);
  const [recordExists, historyExists, linkedUser] = await Promise.all([
    OvertimeRecord.exists({ employee: employee._id }), OvertimeHistory.exists({ 'newData.employee': employee._id }), User.exists({ employee: employee._id })
  ]);
  if (recordExists || historyExists) throw new AppError('This employee has overtime history. Keep the employee for reporting and set the employee inactive instead.');
  if (linkedUser) throw new AppError('This employee is linked to a user account. Unlink or delete the user first.');
  await employee.deleteOne();
  await audit(req.user, 'DELETE', 'Employee', employee._id, { fullName: employee.fullName });
  res.json({ success: true });
});

export const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().populate('department', 'name').populate('employee', 'fullName').select('-passwordHash').sort({ username: 1 }).lean();
  res.json({ success: true, users: users.map((u) => ({ ...u, isPrimaryAdmin: Boolean(u.isPrimaryAdmin), isCurrentUser: String(u._id) === String(req.user._id) })) });
});

export const createUser = asyncHandler(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const role = ['ADMIN', 'REVIEWER', 'DEPARTMENT'].includes(req.body.role) ? req.body.role : 'DEPARTMENT';
  validatePassword(req.body.password);
  if (!username) throw new AppError('Username is required.');
  const patch = { username, passwordHash: await hashPassword(req.body.password), role, canAddVisitor: Boolean(req.body.canAddVisitor), mustChangePassword: true };
  if (role === 'DEPARTMENT') {
    const department = await Department.findOne({ _id: req.body.departmentId, status: 'ACTIVE' });
    if (!department) throw new AppError('Select an active department.');
    patch.department = department._id;
    if (req.body.employeeId) {
      const employee = await Employee.findOne({ _id: req.body.employeeId, department: department._id, status: 'ACTIVE' });
      if (!employee) throw new AppError('Linked employee must belong to the selected department.');
      patch.employee = employee._id;
    }
  }
  const user = await User.create(patch);
  await audit(req.user, 'CREATE', 'User', user._id, { username, role, department: patch.department || null });
  res.status(201).json({ success: true, user: { id: user._id, username: user.username, role: user.role } });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404);
  const username = String(req.body.username ?? user.username).trim().toLowerCase();
  const role = req.body.role ?? user.role;
  if (!username || !['ADMIN', 'REVIEWER', 'DEPARTMENT'].includes(role)) throw new AppError('Valid username and role are required.');
  if (user.isPrimaryAdmin && role !== 'ADMIN') throw new AppError('The primary administrator role cannot be changed.');
  const patch = { username, role, canAddVisitor: req.body.canAddVisitor === undefined ? user.canAddVisitor : Boolean(req.body.canAddVisitor) };
  if (role === 'DEPARTMENT') {
    const department = await Department.findOne({ _id: req.body.departmentId ?? user.department, status: 'ACTIVE' });
    if (!department) throw new AppError('Select an active department.');
    patch.department = department._id;
    patch.employee = null;
    if (req.body.employeeId) {
      const employee = await Employee.findOne({ _id: req.body.employeeId, department: department._id, status: 'ACTIVE' });
      if (!employee) throw new AppError('Linked employee must belong to the selected department.');
      patch.employee = employee._id;
    }
  } else { patch.department = null; patch.employee = null; patch.canAddVisitor = false; }
  if (req.body.status !== undefined) {
    const target = req.body.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
    if (String(user._id) === String(req.user._id) && target !== 'ACTIVE') throw new AppError('You cannot deactivate your own account.');
    if (user.isPrimaryAdmin && target !== 'ACTIVE') throw new AppError('The primary administrator cannot be deactivated.');
    patch.status = target;
  }
  Object.assign(user, patch);
  await user.save();
  await audit(req.user, 'UPDATE', 'User', user._id, patch);
  res.json({ success: true });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404);
  if (String(user._id) === String(req.user._id)) throw new AppError('You cannot delete your own administrator account.');
  if (user.isPrimaryAdmin) throw new AppError('The primary administrator account is protected and cannot be deleted.');
  await user.deleteOne();
  await audit(req.user, 'DELETE', 'User', user._id, { username: user.username, role: user.role });
  res.json({ success: true });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404);
  validatePassword(req.body.newPassword);
  user.passwordHash = await hashPassword(req.body.newPassword);
  user.mustChangePassword = true;
  await user.save();
  await audit(req.user, 'RESET_PASSWORD', 'User', user._id, {});
  res.json({ success: true, message: 'Password reset. The user must change it at next login.' });
});

export const setAllUsersStatus = asyncHandler(async (req, res) => {
  const status = req.body.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
  const result = await User.updateMany({ _id: { $nin: [req.user._id, ...(await User.find({ isPrimaryAdmin: true }).distinct('_id'))] } }, { $set: { status } });
  await audit(req.user, status === 'ACTIVE' ? 'ACTIVATE_ALL' : 'DEACTIVATE_ALL', 'User', 'ALL', { changed: result.modifiedCount, protectedPrimaryAdmin: true, protectedCurrentUser: true });
  res.json({ success: true, status, changed: result.modifiedCount });
});

export const resetTrialCount = asyncHandler(async (req, res) => {
  const { employeeId, year, month } = req.body;
  const record = await OvertimeRecord.findOne({ employee: employeeId, ethiopianYear: Number(year), ethiopianMonth: Number(month) });
  if (!record) throw new AppError('No overtime record exists for this employee and month.', 404);
  if (record.status === 'APPROVED') throw new AppError('Approved records are locked and cannot have their trial count reset.');
  record.submissionCount = 0;
  await record.save();
  await audit(req.user, 'RESET_TRIAL', 'OvertimeRecord', record._id, { employeeId, year, month });
  res.json({ success: true });
});

export const listHolidays = asyncHandler(async (req, res) => {
  const query = { status: 'ACTIVE' };
  if (req.query.year) query.ethiopianYear = Number(req.query.year);
  const holidays = await Holiday.find(query).sort({ ethiopianYear: 1, ethiopianMonth: 1, ethiopianDay: 1 }).lean();
  res.json({ success: true, holidays });
});

export const addHoliday = asyncHandler(async (req, res) => {
  const year = Number(req.body.year), month = Number(req.body.month), day = Number(req.body.day);
  if (!isValidEthiopianDate(year, month, day)) throw new AppError('Invalid Ethiopian date.');
  const name = String(req.body.name || '').trim();
  if (!name) throw new AppError('Holiday name is required.');
  const dateFilter = { ethiopianYear: year, ethiopianMonth: month, ethiopianDay: day };
  const existing = await Holiday.findOne(dateFilter);
  if (existing?.status === 'ACTIVE') {
    throw new AppError('A holiday is already registered on this Ethiopian date.', 409);
  }
  // Reuse the inactive record because the legacy compound unique index also
  // covers inactive rows. This preserves its history and avoids index changes.
  const holiday = existing || new Holiday({ ...dateFilter, createdBy: req.user._id });
  holiday.name = name;
  holiday.type = String(req.body.type || 'PUBLIC');
  holiday.status = 'ACTIVE';
  holiday.createdBy = req.user._id;
  await holiday.save();
  await audit(req.user, existing ? 'REACTIVATE' : 'CREATE', 'Holiday', holiday._id, { year, month, day, name });
  res.status(existing ? 200 : 201).json({ success: true, holiday });
});

export const updateHoliday = asyncHandler(async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);
  if (!holiday) throw new AppError('Holiday not found.', 404);
  const year = Number(req.body.year ?? holiday.ethiopianYear);
  const month = Number(req.body.month ?? holiday.ethiopianMonth);
  const day = Number(req.body.day ?? holiday.ethiopianDay);
  if (!isValidEthiopianDate(year, month, day)) throw new AppError('Invalid Ethiopian date.');
  holiday.ethiopianYear = year; holiday.ethiopianMonth = month; holiday.ethiopianDay = day;
  if (req.body.name !== undefined) holiday.name = String(req.body.name).trim();
  if (req.body.type !== undefined) holiday.type = String(req.body.type);
  await holiday.save();
  await audit(req.user, 'UPDATE', 'Holiday', holiday._id, { year, month, day, name: holiday.name });
  res.json({ success: true, holiday });
});

export const deleteHoliday = asyncHandler(async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);
  if (!holiday) throw new AppError('Holiday not found.', 404);
  holiday.status = 'INACTIVE';
  await holiday.save();
  await audit(req.user, 'DEACTIVATE', 'Holiday', holiday._id, {});
  res.json({ success: true });
});

export const updateBulkExcelSetting = asyncHandler(async (req, res) => {
  const enabled = Boolean(req.body.enabled);
  await setSetting('BULK_EXCEL_ENABLED', enabled, req.user._id, 'Allow department Excel template download and upload');
  const verified = await getSetting('BULK_EXCEL_ENABLED', false);
  if (Boolean(verified) !== enabled) throw new AppError('System setting read-back did not match the requested value.', 500);
  await audit(req.user, 'SET_BULK_EXCEL', 'SystemSetting', 'BULK_EXCEL_ENABLED', { enabled });
  res.json({ success: true, enabled: Boolean(verified), verified: true });
});


export const updatePdfDownloadSetting = asyncHandler(async (req, res) => {
  const enabled = req.body.enabled === true || String(req.body.enabled).toLowerCase() === 'true';
  await setSetting('PDF_DOWNLOAD_ENABLED', enabled, req.user._id, 'Allow department users to download approved monthly PDF reports');
  const verified = await getSetting('PDF_DOWNLOAD_ENABLED', false);
  if (Boolean(verified) !== enabled) throw new AppError('PDF download setting read-back did not match the requested value.', 500);
  await audit(req.user, 'SET_PDF_DOWNLOAD', 'SystemSetting', 'PDF_DOWNLOAD_ENABLED', { enabled });
  res.json({ success: true, enabled: Boolean(verified), verified: true });
});

export const getAuditLog = asyncHandler(async (req, res) => {
  const { AuditLog } = await import('../models/index.js');
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(300).lean();
  res.json({ success: true, logs });
});


export const updateCalendarEntrySetting = asyncHandler(async (req, res) => {
  const enabled = req.body.enabled === true || String(req.body.enabled).toLowerCase() === 'true';
  await setSetting('CALENDAR_ENTRY_ENABLED', enabled, req.user._id, 'Allow department calendar-based overtime entry');
  const verified = await getSetting('CALENDAR_ENTRY_ENABLED', false);
  if (Boolean(verified) !== enabled) throw new AppError('Calendar entry setting read-back did not match the requested value.', 500);
  await audit(req.user, 'SET_CALENDAR_ENTRY', 'SystemSetting', 'CALENDAR_ENTRY_ENABLED', { enabled });
  res.json({ success: true, enabled: Boolean(verified), verified: true });
});

export const updateSecondaryAdminSettingsAccess = asyncHandler(async (req, res) => {
  if (!req.user.isPrimaryAdmin) throw new AppError('Only the primary administrator can change secondary administrator settings access.', 403);
  const enabled = req.body.enabled === true || String(req.body.enabled).toLowerCase() === 'true';
  await setSetting('SECONDARY_ADMIN_SETTINGS_ENABLED', enabled, req.user._id, 'Allow secondary administrators to access System Settings');
  const verified = await getSetting('SECONDARY_ADMIN_SETTINGS_ENABLED', false);
  if (Boolean(verified) !== enabled) throw new AppError('Secondary administrator settings access read-back failed.', 500);
  await audit(req.user, 'SET_SECONDARY_ADMIN_SETTINGS_ACCESS', 'SystemSetting', 'SECONDARY_ADMIN_SETTINGS_ENABLED', { enabled });
  res.json({ success: true, enabled: Boolean(verified), verified: true });
});
