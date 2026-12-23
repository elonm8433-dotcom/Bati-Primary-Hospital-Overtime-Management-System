import { OvertimeRecord, OvertimeHistory, Department, Employee } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  getDepartmentEntryContext, previewDepartmentOvertime, submitDepartmentOvertime,
  adminInsertOvertime, listOvertimeRecords, getRecordHistory,
  reviewOvertimeRecord, returnApprovedToPending, resetSubmissionCount, getVisitorAccess, serializeRecord, submitCalendarOvertime
} from '../services/overtimeService.js';
import { importOvertimeWorkbook, createOvertimeTemplateBuffer } from '../services/excelImportService.js';
import { audit } from '../services/auditService.js';
import { getSetting } from '../config/defaultSettings.js';

export const entryContext = asyncHandler(async (req, res) => {
  const data = await getDepartmentEntryContext(req.user, req.query.year, req.query.month);
  res.json({ success: true, data });
});

export const preview = asyncHandler(async (req, res) => {
  const data = await previewDepartmentOvertime(req.user, req.body);
  res.json({ success: true, data });
});

export const submit = asyncHandler(async (req, res) => {
  const data = await submitDepartmentOvertime(req.user, req.body);
  res.status(201).json({ success: true, data });
});

export const submitCalendar = asyncHandler(async (req, res) => {
  const data = await submitCalendarOvertime(req.user, req.body);
  res.status(201).json({ success: true, data });
});

export const visitorAccess = asyncHandler(async (req, res) => {
  const data = await getVisitorAccess(req.user);
  res.json({ success: true, data });
});

export const adminInsert = asyncHandler(async (req, res) => {
  const data = await adminInsertOvertime(req.user, req.body);
  res.status(201).json({ success: true, data });
});

export const records = asyncHandler(async (req, res) => {
  const data = await listOvertimeRecords(req.user, req.query);
  res.json({ success: true, records: data });
});

export const history = asyncHandler(async (req, res) => {
  const record = await OvertimeRecord.findById(req.params.id).lean();
  if (!record) throw new AppError('Record not found.', 404);
  if (req.user.role === 'DEPARTMENT'
    && String(record.department) !== String(req.user.department)
    && String(record.homeDepartment) !== String(req.user.department)) {
    throw new AppError('You are not authorized to view this record history.', 403);
  }
  const rows = await getRecordHistory(req.params.id);
  res.json({ success: true, history: rows });
});

export const review = asyncHandler(async (req, res) => {
  const data = await reviewOvertimeRecord(req.user, req.params.id, req.body.decision, req.body.reason);
  res.json({ success: true, record: data });
});

export const returnToPending = asyncHandler(async (req, res) => {
  const data = await returnApprovedToPending(req.user, req.params.id);
  res.json({ success: true, record: data });
});

export const resetTrial = asyncHandler(async (req, res) => {
  const data = await resetSubmissionCount(req.user, req.body.employeeId, req.body.year, req.body.month);
  res.json({ success: true, ...data });
});

export const adminEntryOptions = asyncHandler(async (req, res) => {
  const departments = await Department.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean();
  const employees = await Employee.find({ status: 'ACTIVE' }).populate('department', 'name').sort({ fullName: 1 }).lean();
  res.json({ success: true, departments, employees: employees.map((e) => ({ id: e._id, name: e.fullName, salary: e.monthlySalary, departmentId: e.department?._id, departmentName: e.department?.name })) });
});

export const downloadTemplate = asyncHandler(async (req, res) => {
  const admin = req.user.role === 'ADMIN';
  if (!admin && !(await getSetting('BULK_EXCEL_ENABLED', true))) throw new AppError('Excel upload is currently disabled by the administrator.');
  const departmentId = admin ? req.query.departmentId : req.user.department;
  if (!departmentId) throw new AppError('Select a department.');
  const department = await Department.findOne({ _id: departmentId, status: 'ACTIVE' });
  if (!department) throw new AppError('Department not found.', 404);
  const employees = await Employee.find({ department: department._id, status: 'ACTIVE' }).sort({ fullName: 1 }).lean();
  if (!employees.length) throw new AppError('No active employees found in this department.');
  const year = Number(req.query.year), month = Number(req.query.month);
  if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(month) || month < 1 || month > 13) throw new AppError('Select a valid Ethiopian year and month.');
  const buffer = await createOvertimeTemplateBuffer(department, employees, year, month, admin);
  await audit(req.user, 'DOWNLOAD_EXCEL_TEMPLATE', 'Department', department._id, { year, month, admin });
  const name = `Overtime_Template_${department.name.replace(/[^A-Za-z0-9_-]/g, '_')}_${year}_${month}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(buffer);
});

export const uploadWorkbook = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Choose the completed Excel workbook first.');
  const admin = req.user.role === 'ADMIN';
  const data = await importOvertimeWorkbook({
    user: req.user, buffer: req.file.buffer, year: req.body.year, month: req.body.month,
    departmentId: admin ? req.body.departmentId : '', admin
  });
  res.json({ success: true, data });
});

export const getOwnStatus = asyncHandler(async (req, res) => {
  if (req.user.role !== 'DEPARTMENT') throw new AppError('Department access is required.', 403);
  const rows = await OvertimeRecord.find({ department: req.user.department }).sort({ updatedAt: -1 }).limit(50).lean();
  res.json({ success: true, records: rows.map(serializeRecord) });
});
