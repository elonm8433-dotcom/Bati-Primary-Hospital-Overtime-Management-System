import jwt from 'jsonwebtoken';
import { User, Department, Session } from '../models/index.js';
import AppError from '../utils/AppError.js';

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AppError('Please sign in to continue.', 401);
    let decoded;
    try { decoded = jwt.verify(token, process.env.JWT_SECRET); }
    catch { throw new AppError('Your session has expired. Please sign in again.', 401); }
    if (!decoded.jti || !(await Session.exists({ jti: decoded.jti, user: decoded.sub, expiresAt: { $gt: new Date() } }))) {
      throw new AppError('Your session has ended. Please sign in again.', 401);
    }
    const user = await User.findById(decoded.sub).select('-passwordHash');
    if (!user || user.status !== 'ACTIVE') throw new AppError('This account is inactive or no longer exists.', 401);
    if (user.role === 'DEPARTMENT') {
      const department = await Department.findById(user.department);
      if (!department || department.status !== 'ACTIVE') throw new AppError('Your department is inactive. Contact the administrator.', 403);
    }
    req.user = user;
    req.authJti = decoded.jti;
    next();
  } catch (error) { next(error); }
}

export function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new AppError('You are not authorized to perform this action.', 403));
    next();
  };
}

export function requirePasswordChanged(req, res, next) {
  if (req.user?.mustChangePassword && !req.path.startsWith('/auth/change-password')) {
    return next(new AppError('You must change your temporary password before using the system.', 403));
  }
  next();
}
