import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { publicDepartments, setupStatus, createFirstAdmin, login, me, changePassword, logout } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
const loginLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, skipSuccessfulRequests: true, message: { success: false, message: 'Too many failed login attempts. Try again after 10 minutes.' } });
router.get('/departments', publicDepartments);
router.get('/setup-status', setupStatus);
router.post('/setup', loginLimiter, createFirstAdmin);
router.post('/login', loginLimiter, login);
router.get('/me', authenticate, me);
router.post('/change-password', authenticate, changePassword);
router.post('/logout', authenticate, logout);
export default router;
