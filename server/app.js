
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

// Read allowed origins from the environment variable.
const allowedOrigins = String(
  process.env.CLIENT_ORIGIN || 'http://localhost:5173'
)
  .split(',')
  .map((x) => x.trim().replace(/\/$/, ''))
  .filter(Boolean);

console.log('CLIENT_ORIGIN configured:', process.env.CLIENT_ORIGIN);
console.log('Allowed origins:', allowedOrigins);

app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: 'cross-origin'
    }
  })
);

// CORS configuration.
app.use(
  cors({
    origin: (origin, callback) => {
      console.log('Incoming request origin:', origin);

      // Allow requests without an Origin header.
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/$/, '');

      // Allow explicitly configured origins.
      const isConfiguredOrigin = allowedOrigins.includes(normalizedOrigin);

      // Always allow the permanent public production domain.
      const isProductionDomain =
        normalizedOrigin ===
        'https://bati-primary-hospital-overtime-mana-navy.vercel.app';

      // Allow preview deployments belonging to this Vercel project.
      const isVercelPreview =
        /^https:\/\/bati-primary-hospital-overtime-management-system-[a-z0-9]+\.vercel\.app$/.test(
          normalizedOrigin
        );

      if (isConfiguredOrigin || isProductionDomain || isVercelPreview) {
        console.log('CORS allowed:', normalizedOrigin);
        return callback(null, true);
      }

      console.error('CORS rejected:', normalizedOrigin);

      return callback(
        new Error(`Origin not allowed: ${normalizedOrigin}`)
      );
    },
    credentials: false
  })
);

// Request body parsing.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// HTTP request logging.
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined'));
}

// API health check.
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    name: 'Bati Hospital Overtime API',
    timestamp: new Date().toISOString()
  });
});

// API routes.
app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);

// Static frontend files.
const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const publicDir = path.join(projectRoot, 'public');

if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }

    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// Error handling.
app.use(notFound);
app.use(errorHandler);

export default app;
