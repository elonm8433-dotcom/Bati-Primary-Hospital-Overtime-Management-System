import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import authRoutes from './routes/authRoutes.js';
import apiRoutes from './routes/apiRoutes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();
// Vercel forwards the original client IP through X-Forwarded-For.
app.set('trust proxy', 1);
const allowedOrigins = String(process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((x) => x.trim().replace(/\/$/, ''));
console.log('CLIENT_ORIGIN configured:', process.env.CLIENT_ORIGIN);
console.log('Allowed origins:', allowedOrigins);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: (origin, callback) => {
    console.log('Incoming request origin:', origin);
    console.log('Allowed origins:', allowedOrigins);

    if (
      !origin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin)
    ) {
      return callback(null, true);
    }

    return callback(new Error(`Origin not allowed: ${origin}`));
  },
  credentials: false
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));
app.get('/api/health', (req, res) => res.json({ success: true, name: 'Bati Hospital Overtime API', timestamp: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(projectRoot, 'public');

if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}
app.use(notFound);
app.use(errorHandler);
export default app;
