import { Department, OvertimeRecord } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { getMonthlyDepartmentSummary, getAdminReportRows, getPrintReportSections } from '../services/reportService.js';
import { createMonthlyReportXlsx, createDepartmentApprovedPdf, createAllEmployeePaymentXlsx, createAdminManagementSummaryXlsx } from '../services/exportService.js';
import { audit } from '../services/auditService.js';
import { getSetting } from '../config/defaultSettings.js';

function validatePeriod(year, month) {
  const y = Number(year), m = Number(month);
  if (!Number.isInteger(y) || y < 1900 || !Number.isInteger(m) || m < 1 || m > 13) throw new AppError('Select a valid Ethiopian year and month.');
  return { year: y, month: m };
}

export const getOverviewPeriod = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const rows = await OvertimeRecord.find({ ethiopianYear: year }).populate('department homeDepartment', 'name').sort({ updatedAt: -1 }).lean();
  const monthRows = rows.filter((row) => Number(row.ethiopianMonth) === month);
  const sum = (list) => list.reduce((total, row) => total + Number(row.totalPayment || 0), 0);
  res.json({ success: true, data: {
    year, month, pending: monthRows.filter((r) => r.status === 'SUBMITTED').length,
    approved: monthRows.filter((r) => r.status === 'APPROVED').length,
    rejected: monthRows.filter((r) => r.status === 'REJECTED').length,
    pendingPayment: sum(monthRows.filter((r) => r.status === 'SUBMITTED')),
    approvedPayment: sum(monthRows.filter((r) => r.status === 'APPROVED')),
    totalPayment: sum(monthRows.filter((r) => r.status !== 'REJECTED')),
    yearlyPaidPayment: sum(rows.filter((r) => r.status === 'APPROVED')),
    records: monthRows.slice(0, 30).map((row) => ({ ...row, employeeName: row.employeeNameSnapshot, departmentName: row.department?.name || row.homeDepartment?.name || '', id: String(row._id) }))
  } });
});

export const getAdminReport = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const [summary, records] = await Promise.all([
    getMonthlyDepartmentSummary(year, month, req.query.departmentId || ''),
    getAdminReportRows({ year, month, departmentId: req.query.departmentId, employeeId: req.query.employeeId, status: req.query.status, search: req.query.search, sort: req.query.sort })
  ]);
  res.json({ success: true, summary, records });
});

export const generatePrintReport = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.body.year, req.body.month);
  const departmentId = req.body.departmentId || '';
  if (departmentId && !(await Department.exists({ _id: departmentId }))) throw new AppError('Selected department was not found.');
  const sections = await getPrintReportSections(year, month, departmentId);
  await audit(req.user, 'GENERATE_PRINT_REPORT', 'PrintReport', `${year}-${month}`, { departmentId: departmentId || 'ALL', sections: sections.length });
  res.json({ success: true, year, month, departmentId, departments: sections.length, monthName: ['መስከረም','ጥቅምት','ኅዳር','ታኅሣሥ','ጥር','የካቲት','መጋቢት','ሚያዝያ','ግንቦት','ሰኔ','ሐምሌ','ነሐሴ','ጳጉሜ'][month - 1] });
});

export const downloadMonthlyXlsx = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const departmentId = req.query.departmentId || '';
  const buffer = await createMonthlyReportXlsx(year, month, departmentId);
  await audit(req.user, 'DOWNLOAD_PRINTABLE_EXCEL', 'PrintReport', `${year}-${month}`, { departmentId: departmentId || 'ALL' });
  const fileName = `Bati_Overtime_PrintReport_${year}_${String(month).padStart(2, '0')}${departmentId ? '_Department' : '_AllDepartments'}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(buffer);
});

export const downloadManagementSummary = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const departmentId = req.query.departmentId || '';
  const buffer = await createAdminManagementSummaryXlsx(year, month, departmentId);
  await audit(req.user, 'DOWNLOAD_MANAGEMENT_SUMMARY', 'Management Summary', `${year}-${month}`, { departmentId: departmentId || 'ALL' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Bati_Management_Summary_${year}_${month}.xlsx"`);
  res.send(buffer);
});

export const downloadAllEmployeePayment = asyncHandler(async (req, res) => {
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const buffer = await createAllEmployeePaymentXlsx(year, month);
  await audit(req.user, 'DOWNLOAD_ALL_EMPLOYEE_PAYMENT', 'All Employee Payment', `${year}-${month}`, {});
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Bati_All_Employee_Payment_${year}_${month}.xlsx"`);
  res.send(buffer);
});

export const downloadApprovedPdf = asyncHandler(async (req, res) => {
  if (req.user.role !== 'DEPARTMENT') throw new AppError('Department access is required.', 403);
  if (!(await getSetting('PDF_DOWNLOAD_ENABLED', true))) throw new AppError('PDF download has been disabled by the administrator.');
  const { year, month } = validatePeriod(req.query.year, req.query.month);
  const departmentId = req.user.department;
  const relevantRecords = await OvertimeRecord.find({
    ethiopianYear: year, ethiopianMonth: month,
    $and: [
      { $or: [
        { department: departmentId, isVisitor: false },
        { homeDepartment: departmentId, isVisitor: true }
      ] },
      { $or: [
        { actualHours: { $gt: 0 } },
        { onCallWeightedHours: { $gt: 0 } },
        { 'inputs.NormalNightOnCall': { $gt: 0 } },
        { 'inputs.WeekendDayOnCall': { $gt: 0 } },
        { 'inputs.WeekendNightOnCall': { $gt: 0 } },
        { 'inputs.HolidayDayOnCall': { $gt: 0 } },
        { 'inputs.HolidayNightOnCall': { $gt: 0 } }
      ] }
    ]
  }).lean();
  if (!relevantRecords.length) throw new AppError('There are no overtime records to download for this month.');
  if (relevantRecords.some((record) => record.status !== 'APPROVED')) throw new AppError('PDF download is available only after every employee with overtime data for this department and month is approved.');
  const buffer = await createDepartmentApprovedPdf(year, month, departmentId);
  await audit(req.user, 'DOWNLOAD_APPROVED_PDF', 'PrintReport', `${year}-${month}`, { departmentId, records: relevantRecords.length });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Bati_Overtime_${year}_${String(month).padStart(2, '0')}.pdf"`);
  res.send(buffer);
});
