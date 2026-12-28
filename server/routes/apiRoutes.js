import { Router } from 'express';
import multer from 'multer';
import { authenticate, allowRoles, requirePasswordChanged } from '../middleware/auth.js';
import * as admin from '../controllers/adminController.js';
import * as overtime from '../controllers/overtimeController.js';
import * as reports from '../controllers/reportsController.js';
import * as signCheck from '../controllers/signCheckController.js';
import * as reviewer from '../controllers/reviewerController.js';
import * as discovery from '../controllers/discoveryController.js';
import { getSetting } from '../config/defaultSettings.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listOvertimeRecords } from '../services/overtimeService.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

const requireSystemSettingsAccess = async (req, res, next) => {
  try {
    if (req.user?.isPrimaryAdmin) return next();
    const enabled = await getSetting('SECONDARY_ADMIN_SETTINGS_ENABLED', false);
    if (!enabled) return res.status(403).json({ success: false, message: 'System Settings access is disabled for secondary administrators by the primary administrator.' });
    return next();
  } catch (error) { return next(error); }
};

router.use(authenticate, requirePasswordChanged);

// Role-scoped analytics and global search. Controllers enforce record-level scope.
router.get('/analytics', allowRoles('ADMIN', 'REVIEWER', 'DEPARTMENT'), discovery.analytics);
router.get('/search', allowRoles('ADMIN', 'REVIEWER', 'DEPARTMENT'), discovery.globalSearch);

// Administrative dashboard and account/organization management.
router.get('/admin/dashboard', allowRoles('ADMIN'), admin.getDashboard);
router.get('/admin/audit', allowRoles('ADMIN'), admin.getAuditLog);
router.get('/admin/data-sheets', allowRoles('ADMIN'), admin.listDataSheets);
router.get('/admin/data-sheets/search', allowRoles('ADMIN'), admin.searchDataSheets);
router.get('/admin/data-sheets/:year/:month', allowRoles('ADMIN'), admin.getDataSheetMonth);
router.delete('/admin/data-sheets/:year/:month', allowRoles('ADMIN'), admin.deleteDataSheetMonth);
router.delete('/admin/data-sheets/:year/:month/departments/:departmentId', allowRoles('ADMIN'), admin.deleteDataSheetDepartment);
router.delete('/admin/data-sheets/:year/:month/departments/:departmentId/employees/:employeeId', allowRoles('ADMIN'), admin.deleteDataSheetEmployee);
router.delete('/admin/data-sheets/:year', allowRoles('ADMIN'), admin.deleteDataSheetYear);
router.get('/departments', allowRoles('ADMIN'), admin.listDepartments);
router.post('/departments', allowRoles('ADMIN'), admin.createDepartment);
router.patch('/departments/:id', allowRoles('ADMIN'), admin.updateDepartment);
router.delete('/departments/:id', allowRoles('ADMIN'), admin.deleteDepartment);
router.get('/employees', allowRoles('ADMIN'), admin.listEmployees);
router.post('/employees', allowRoles('ADMIN'), admin.createEmployee);
router.patch('/employees/:id', allowRoles('ADMIN'), admin.updateEmployee);
router.delete('/employees/:id', allowRoles('ADMIN'), admin.deleteEmployee);
router.get('/users', allowRoles('ADMIN'), admin.listUsers);
router.post('/users', allowRoles('ADMIN'), admin.createUser);
router.patch('/users/:id', allowRoles('ADMIN'), admin.updateUser);
router.delete('/users/:id', allowRoles('ADMIN'), admin.deleteUser);
router.post('/users/:id/reset-password', allowRoles('ADMIN'), admin.resetPassword);
router.post('/users/bulk-status', allowRoles('ADMIN'), admin.setAllUsersStatus);
router.get('/holidays', allowRoles('ADMIN'), admin.listHolidays);
router.post('/holidays', allowRoles('ADMIN'), admin.addHoliday);
router.patch('/holidays/:id', allowRoles('ADMIN'), admin.updateHoliday);
router.delete('/holidays/:id', allowRoles('ADMIN'), admin.deleteHoliday);
router.put('/settings/bulk-excel', allowRoles('ADMIN'), requireSystemSettingsAccess, admin.updateBulkExcelSetting);
router.put('/settings/pdf-download', allowRoles('ADMIN'), requireSystemSettingsAccess, admin.updatePdfDownloadSetting);
router.put('/settings/calendar-entry', allowRoles('ADMIN'), requireSystemSettingsAccess, admin.updateCalendarEntrySetting);
router.put('/settings/secondary-admin-access', allowRoles('ADMIN'), admin.updateSecondaryAdminSettingsAccess);

// Shared overtime, department user workflow, approvals and history.
router.get('/overtime/entry-context', allowRoles('DEPARTMENT'), overtime.entryContext);
router.get('/overtime/visitor-access', allowRoles('DEPARTMENT'), overtime.visitorAccess);
router.post('/overtime/preview', allowRoles('DEPARTMENT'), overtime.preview);
router.post('/overtime', allowRoles('DEPARTMENT'), overtime.submit);
router.post('/overtime/calendar-submit', allowRoles('DEPARTMENT'), overtime.submitCalendar);
router.get('/overtime/records', allowRoles('ADMIN', 'DEPARTMENT'), overtime.records);
router.get('/overtime/records/:id/history', allowRoles('ADMIN', 'DEPARTMENT'), overtime.history);
router.post('/overtime/reset-trial', allowRoles('ADMIN'), overtime.resetTrial);
router.patch('/overtime/:id/review', allowRoles('ADMIN'), overtime.review);
router.post('/overtime/:id/return-to-pending', allowRoles('ADMIN'), overtime.returnToPending);
router.get('/overtime/admin-entry-options', allowRoles('ADMIN'), overtime.adminEntryOptions);
router.post('/overtime/admin-entry', allowRoles('ADMIN'), overtime.adminInsert);
router.get('/overtime/template.xlsx', allowRoles('ADMIN', 'DEPARTMENT'), overtime.downloadTemplate);
router.post('/overtime/import', allowRoles('ADMIN', 'DEPARTMENT'), upload.single('file'), overtime.uploadWorkbook);

// Reports and exports.
router.get('/reports/admin', allowRoles('ADMIN'), reports.getAdminReport);
router.get('/reports/overview-period', allowRoles('ADMIN'), reports.getOverviewPeriod);
router.post('/reports/generate-print', allowRoles('ADMIN'), reports.generatePrintReport);
router.get('/reports/print.xlsx', allowRoles('ADMIN'), reports.downloadMonthlyXlsx);
router.get('/reports/management-summary.xlsx', allowRoles('ADMIN'), reports.downloadManagementSummary);
router.get('/reports/all-employee-payment.xlsx', allowRoles('ADMIN', 'REVIEWER'), reports.downloadAllEmployeePayment);
router.get('/reports/approved.pdf', allowRoles('DEPARTMENT'), reports.downloadApprovedPdf);

// Exact-month paper signature comparison; reviewers are read-only except save comparison values.
router.get('/sign-check/context', allowRoles('ADMIN', 'REVIEWER'), signCheck.context);
router.post('/sign-check/compare', allowRoles('ADMIN', 'REVIEWER'), signCheck.compare);
router.post('/sign-check/notification', allowRoles('ADMIN'), signCheck.sendNotification);
router.post('/sign-check/:recordId/resolve', allowRoles('ADMIN'), signCheck.resolve);

// Reviewer overview and approved payment workbook.
router.get('/reviewer/overview', allowRoles('ADMIN', 'REVIEWER'), reviewer.overview);

// User-specific record list and live setting status.
router.get('/department/records', allowRoles('DEPARTMENT'), overtime.getOwnStatus);
router.get('/features', asyncHandler(async (req, res) => {
  const [enabled, pdfDownloadEnabled, calendarEntryEnabled] = await Promise.all([
    getSetting('BULK_EXCEL_ENABLED', true), getSetting('PDF_DOWNLOAD_ENABLED', true), getSetting('CALENDAR_ENTRY_ENABLED', false)
  ]);
  res.json({ success: true, bulkExcelEnabled: Boolean(enabled), pdfDownloadEnabled: Boolean(pdfDownloadEnabled), calendarEntryEnabled: Boolean(calendarEntryEnabled) });
}));

export default router;
