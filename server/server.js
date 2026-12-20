import 'dotenv/config';
import app from './app.js';
import { connectDatabase } from './config/database.js';
import { ensureDefaultSettings } from './config/defaultSettings.js';

const port = Number(process.env.PORT || 5000);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in server/.env.');
}

try {
  await connectDatabase();
  await ensureDefaultSettings();
  app.listen(port, () => console.log(`Bati Hospital Overtime API listening on http://localhost:${port}`));
} catch (error) {
  console.error('Unable to start the application:', error);
  process.exit(1);
}
