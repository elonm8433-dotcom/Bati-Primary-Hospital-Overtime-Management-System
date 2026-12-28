
import mongoose from 'mongoose';
import { Department, Employee, OvertimeRecord, User, Holiday } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';

function validPeriod(year, month) {
  const y = Number(year), m = Number(month);
  if (!Number.isInteger(y) || y < 1900 || !Number.isInteger(m) || m < 1 || m > 13) {
    throw new AppError('Choose a valid Ethiopian year and month.');
  }
  return { year: y, month: m };
}
function scopedRecordFilter(user) {
  if (user.role === 'DEPARTMENT') {
    return { $or: [
      { department: user.department },
      { homeDepartment: user.department, isVisitor: true }
    ] };
  }
  return {};
}

export const analytics = asyncHandler(async (req, res) => {
  const from = validPeriod(req.query.fromYear, req.query.fromMonth);
  const to = validPeriod(req.query.toYear, req.query.toMonth);
  const fromKey = from.year * 13 + from.month;
  const toKey = to.year * 13 + to.month;
  if (toKey < fromKey) throw new AppError('The end period must not be earlier than the start period.');
  if (toKey - fromKey > 60) throw new AppError('Choose a date range of five Ethiopian years or less.');

  const match = {
    ...scopedRecordFilter(req.user),
    $and: [
      { $or: [
        { ethiopianYear: { $gt: from.year } },
        { ethiopianYear: from.year, ethiopianMonth: { $gte: from.month } }
      ] },
      { $or: [
        { ethiopianYear: { $lt: to.year } },
        { ethiopianYear: to.year, ethiopianMonth: { $lte: to.month } }
      ] }
    ]
  };
  if (req.user.role === 'DEPARTMENT' && req.query.departmentId && String(req.query.departmentId) !== String(req.user.department)) {
    throw new AppError('You are not authorized to view another department.', 403);
  }
  if (req.query.employeeId) {
    if (!mongoose.isValidObjectId(req.query.employeeId)) throw new AppError('Invalid employee selection.');
    if (req.user.role === 'REVIEWER') throw new AppError('Individual employee analytics are not available to reviewer accounts.', 403);
    const employee = await Employee.findById(req.query.employeeId).select('department').lean();
    if (!employee || (req.user.role === 'DEPARTMENT' && String(employee.department) !== String(req.user.department))) {
      throw new AppError('You are not authorized to view this employee.', 403);
    }
    match.employee = new mongoose.Types.ObjectId(req.query.employeeId);
  }
  const [monthly, departments, statuses, employees] = await Promise.all([
    OvertimeRecord.aggregate([
      { $match: match },
      { $group: { _id: { year: '$ethiopianYear', month: '$ethiopianMonth' }, hours: { $sum: '$actualHours' }, records: { $sum: 1 }, payment: { $sum: '$totalPayment' } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]),
    OvertimeRecord.aggregate([
      { $match: match },
      { $group: { _id: '$department', hours: { $sum: '$actualHours' }, records: { $sum: 1 } } },
      { $sort: { hours: -1 } },
      { $limit: 40 },
      { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'department' } },
      { $unwind: { path: '$department', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, departmentId: '$_id', name: { $ifNull: ['$department.name', 'Unknown department'] }, hours: 1, records: 1 } }
    ]),
    OvertimeRecord.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 }, hours: { $sum: '$actualHours' } } },
      { $sort: { _id: 1 } }
    ]),
    req.user.role === 'REVIEWER' ? Promise.resolve([]) : Employee.find({
      status: 'ACTIVE',
      ...(req.user.role === 'DEPARTMENT' ? { department: req.user.department } : {})
    }).select('_id fullName department legacyId').populate('department', 'name').sort({ fullName: 1 }).limit(1000).lean()
  ]);
  res.json({ success: true, data: {
    from, to, monthly: monthly.map((r) => ({ year: r._id.year, month: r._id.month, hours: r.hours, records: r.records, payment: r.payment })),
    departments, statuses: statuses.map((r) => ({ status: r._id, count: r.count, hours: r.hours })),
    employees: employees.map((e) => ({ id: String(e._id), name: e.fullName, departmentName: e.department?.name || '', identifier: e.legacyId || '' }))
  } });
});

export const globalSearch = asyncHandler(async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  if (query.length < 2) throw new AppError('Enter at least two characters to search.');
  const safe = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(safe, 'i');
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 50);
  const results = [];
  const add = (item) => { if (results.length < limit) results.push(item); };

  const departments = await Department.find({
    status: 'ACTIVE',
    ...(req.user.role === 'DEPARTMENT' ? { _id: req.user.department } : {}),
    name: regex
  }).select('_id name').limit(15).lean();
  for (const d of departments) add({ id: String(d._id), type: 'department', title: d.name, subtitle: 'Department', destination: req.user.role === 'ADMIN' ? 'departments' : 'report' });

  if (req.user.role !== 'REVIEWER' && results.length < limit) {
    const employees = await Employee.find({
      status: 'ACTIVE',
      ...(req.user.role === 'DEPARTMENT' ? { department: req.user.department } : {}),
      $or: [{ fullName: regex }, { legacyId: regex }]
    }).populate('department', 'name').select('_id fullName legacyId department').limit(20).lean();
    for (const e of employees) add({ id: String(e._id), type: 'employee', title: e.fullName, subtitle: `${e.department?.name || ''}${e.legacyId ? ` · ${e.legacyId}` : ''}`, destination: req.user.role === 'ADMIN' ? 'employees' : 'report' });
  }

  if (req.user.role === 'ADMIN' && results.length < limit) {
    const users = await User.find({ $or: [{ username: regex }] }).select('_id username role department').populate('department', 'name').limit(15).lean();
    for (const account of users) add({ id: String(account._id), type: 'user', title: account.username, subtitle: `${account.role}${account.department?.name ? ` · ${account.department.name}` : ''}`, destination: 'users' });
    const holidays = await Holiday.find({ name: regex }).select('_id name ethiopianYear ethiopianMonth ethiopianDay').limit(15).lean();
    for (const holiday of holidays) add({ id: String(holiday._id), type: 'holiday', title: holiday.name, subtitle: `${holiday.ethiopianYear}/${holiday.ethiopianMonth}/${holiday.ethiopianDay}`, destination: 'holidays' });
  }

  if (req.user.role !== 'REVIEWER' && results.length < limit) {
    const recordTerms = [{ employeeNameSnapshot: regex }, { createdByUsername: regex }, { legacyId: regex }];
    if (mongoose.isValidObjectId(query)) recordTerms.push({ _id: new mongoose.Types.ObjectId(query) });
    const scope = scopedRecordFilter(req.user);
    const recordFilter = Object.keys(scope).length ? { $and: [scope, { $or: recordTerms }] } : { $or: recordTerms };
    const records = await OvertimeRecord.find(recordFilter)
      .select('_id employeeNameSnapshot status ethiopianYear ethiopianMonth department homeDepartment isVisitor')
      .populate('department homeDepartment', 'name')
      .sort({ updatedAt: -1 }).limit(20).lean();
    for (const r of records) add({
      id: String(r._id), type: 'overtime', title: r.employeeNameSnapshot,
      subtitle: `${r.ethiopianYear}/${r.ethiopianMonth} · ${r.status === 'SUBMITTED' ? 'PENDING' : r.status} · ${(r.department?.name || r.homeDepartment?.name || '')}`,
      destination: req.user.role === 'ADMIN' ? 'approval' : 'report'
    });
  }

  const reportTerms = /report|payment|summary|sign.?check|audit/i;
  if (reportTerms.test(query)) {
    if (req.user.role === 'ADMIN') add({ id: 'admin-reports', type: 'report', title: 'Overtime reports', subtitle: 'Monthly reports and management summaries', destination: 'reports' });
    if (req.user.role === 'REVIEWER') {
      add({ id: 'reviewer-payments', type: 'report', title: 'All employee payment report', subtitle: 'Authorized reviewer report', destination: 'payments' });
      add({ id: 'reviewer-signcheck', type: 'report', title: 'Sign Check', subtitle: 'Paper-signature verification', destination: 'signcheck' });
    }
    if (req.user.role === 'DEPARTMENT') add({ id: 'department-report', type: 'report', title: 'Department overtime report', subtitle: 'Your department reporting records', destination: 'report' });
  }
  res.json({ success: true, query, results: results.slice(0, limit) });
});
