import bcrypt from 'bcryptjs';
import AppError from '../utils/AppError.js';

export function validatePassword(password) {
  if (typeof password !== 'string' || !password || !/^[A-Za-z0-9]+$/.test(password)) {
    throw new AppError('Password must contain only letters and numbers.');
  }
}

export async function hashPassword(password) {
  validatePassword(password);
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(String(password || ''), String(hash || ''));
}
