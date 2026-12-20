import { Department, Employee, User, OvertimeRecord } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const overview = asyncHandler(async (req, res) => {
  const [departments, employees, users, records] = await Promise.all([
    Department.find({ status: 'ACTIVE' }).countDocuments(),
    Employee.find({ status: 'ACTIVE' }).countDocuments(),
    User.find({ status: 'ACTIVE' }).countDocuments(),
    OvertimeRecord.find().select('status totalPayment').lean()
  ]);
  res.json({ success: true, summary: {
    departments, employees, users,
    pending: records.filter((r) => r.status === 'SUBMITTED').length,
    approved: records.filter((r) => r.status === 'APPROVED').length,
    rejected: records.filter((r) => r.status === 'REJECTED').length,
    totalPayment: records.filter((r) => r.status !== 'REJECTED').reduce((s, r) => s + Number(r.totalPayment || 0), 0)
  }, departmentsList: await Department.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean() });
});
