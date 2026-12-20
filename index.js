
import express from 'express';
import app from './server/app.js';
import { connectDatabase } from './server/config/database.js';
import { ensureDefaultSettings } from './server/config/defaultSettings.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters.');
}

await connectDatabase();
await ensureDefaultSettings();

export default app;
