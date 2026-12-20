import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { User, Department, SystemSetting, Session } from '../models/index.js';
import { hashPassword, verifyPassword, validatePassword } from '../services/passwordService.js';
import { audit } from '../services/auditService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function issueToken(user) {
  const jti = randomUUID();
  const token = jwt.sign({ sub: user._id.toString(), role: user.role, jti }, process.env.JWT_SECRET, { expiresIn: process.env.SESSION_TTL || '6h' });
  const decoded = jwt.decode(token);
  return { token, jti, expiresAt: new Date(decoded.exp * 1000) };
}

export const publicDepartments = asyncHandler(async (req, res) => {
  const departments = await Department.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean();
  res.json({ success: true, departments: departments.map((d) => ({ id: d._id, name: d.name })) });
});

export const setupStatus = asyncHandler(async (req, res) => {
  const administratorExists = await User.exists({ role: 'ADMIN', status: 'ACTIVE' });
  const consumed = await SystemSetting.findOne({ key: 'BOOTSTRAP_CONSUMED' }).lean();
  res.json({ success: true, needsSetup: !administratorExists && !consumed?.value, appName: 'Bati Hospital Overtime Management System' });
});

export const createFirstAdmin = asyncHandler(async (req, res) => {
  const { username, password, bootstrapKey } = req.body;
  if (!String(username || '').trim()) throw new AppError('Administrator username is required.');
  validatePassword(password);
  const expectedKey = process.env.BOOTSTRAP_KEY;
  if (!expectedKey || !bootstrapKey || String(bootstrapKey) !== expectedKey) throw new AppError('Invalid bootstrap key. Configure BOOTSTRAP_KEY in the server .env file.', 401);
  const administratorExists = await User.exists({ role: 'ADMIN', status: 'ACTIVE' });
  const consumed = await SystemSetting.findOne({ key: 'BOOTSTRAP_CONSUMED' }).lean();
  if (administratorExists || consumed?.value) throw new AppError('First administrator setup has already been completed.', 409);
  const user = await User.create({
    username: String(username).trim().toLowerCase(),
    passwordHash: await hashPassword(password), role: 'ADMIN', status: 'ACTIVE',
    isPrimaryAdmin: true, mustChangePassword: false
  });
  await SystemSetting.findOneAndUpdate({ key: 'BOOTSTRAP_CONSUMED' }, { $set: { value: true, description: 'One-time administrator bootstrap completed.' } }, { upsert: true });
  await SystemSetting.findOneAndUpdate({ key: 'PRIMARY_ADMIN_ID' }, { $set: { value: user._id.toString() } }, { upsert: true });
  await audit(user, 'CREATE_FIRST_ADMIN', 'User', user._id, { username: user.username });
  res.status(201).json({ success: true, message: 'Administrator created. Sign in now.' });
});

export const login = asyncHandler(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!username || !password) throw new AppError('Enter your username and password.', 400);
  const user = await User.findOne({ username, status: 'ACTIVE' }).select('+passwordHash');
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new AppError('Invalid username or password.', 401);
  if (user.role === 'DEPARTMENT') {
    if (!req.body.departmentId || String(req.body.departmentId) !== String(user.department)) throw new AppError('The selected department does not match this account.', 403);
    const department = await Department.findById(user.department);
    if (!department || department.status !== 'ACTIVE') throw new AppError('Your department is inactive. Contact the administrator.', 403);
  }
  user.lastLoginAt = new Date();
  await user.save();
  await audit(user, 'LOGIN', 'User', user._id, {});
  const issued = issueToken(user);
  await Session.create({ jti: issued.jti, user: user._id, expiresAt: issued.expiresAt });
  res.json({
    success: true, token: issued.token,
    user: {
      id: user._id, username: user.username, role: user.role,
      departmentId: user.department || '', employeeId: user.employee || '',
      canAddVisitor: user.canAddVisitor, mustChangePassword: user.mustChangePassword,
      isPrimaryAdmin: user.isPrimaryAdmin
    }
  });
});

export const me = asyncHandler(async (req, res) => {
  const user = req.user;
  res.json({ success: true, user: {
    id: user._id, username: user.username, role: user.role,
    departmentId: user.department || '', employeeId: user.employee || '',
    canAddVisitor: user.canAddVisitor, mustChangePassword: user.mustChangePassword,
    isPrimaryAdmin: user.isPrimaryAdmin
  } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (newPassword !== confirmPassword) throw new AppError('New password and confirmation do not match.');
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw new AppError('Current password is incorrect.', 401);
  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();
  await audit(user, 'CHANGE_PASSWORD', 'User', user._id, {});
  res.json({ success: true, message: 'Password changed successfully.' });
});

export const logout = asyncHandler(async (req, res) => {
  await Session.deleteOne({ jti: req.authJti, user: req.user._id });
  await audit(req.user, 'LOGOUT', 'User', req.user._id, {});
  res.json({ success: true });
});
