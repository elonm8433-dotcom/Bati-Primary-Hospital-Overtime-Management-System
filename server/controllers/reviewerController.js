import { Department, Employee, User, OvertimeRecord } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const overview = asyncHandler(async (req, res) => {
  const year = Number(req.query.year); const month = Number(req.query.month);
  const validPeriod = Number.isInteger(year) && year >= 1900 && Number.isInteger(month) && month >= 1 && month <= 13;
  const recordFilter = validPeriod ? { ethiopianYear: year, ethiopianMonth: month } : {};
  const [departments, employees, users, records] = await Promise.all([
    Department.find({ status: 'ACTIVE' }).countDocuments(),
    Employee.find({ status: 'ACTIVE' }).countDocuments(),
    User.find({ status: 'ACTIVE' }).countDocuments(),
    OvertimeRecord.find(recordFilter).select('status totalPayment').lean()
  ]);
  res.json({ success: true, summary: {
    departments, employees, users,
    pending: records.filter((r) => r.status === 'SUBMITTED').length,
    approved: records.filter((r) => r.status === 'APPROVED').length,
    rejected: records.filter((r) => r.status === 'REJECTED').length,
    totalPayment: records.filter((r) => r.status !== 'REJECTED').reduce((s, r) => s + Number(r.totalPayment || 0), 0)
  }, departmentsList: await Department.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean() });
});
