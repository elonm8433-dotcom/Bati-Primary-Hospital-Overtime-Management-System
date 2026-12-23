import { SystemSetting } from '../models/index.js';

const DEFAULTS = [
  ['MAX_SUBMISSIONS', 3, 'Maximum submissions per employee per Ethiopian month'],
  ['BASE_MONTHLY_HOURS', 450, 'Base monthly hours from Version 14'],
  ['WEEKEND_DAY_HOURS', 9, 'Addition per Saturday or Sunday'],
  ['WEEKDAY_HOLIDAY_HOURS', 9, 'Net addition per weekday holiday'],
  ['SALARY_DIVISOR', 30, 'Monthly salary divisor'],
  ['DAILY_WORK_HOURS', 8, 'Daily work-hour divisor'],
  ['CURRENCY', 'ETB', 'Payment currency'],
  ['CALENDAR', 'ETHIOPIAN', 'Calendar used by the application'],
  ['BULK_EXCEL_ENABLED', true, 'Allow department Excel template download and upload'],
  ['PDF_DOWNLOAD_ENABLED', true, 'Allow department users to download approved monthly PDF reports'],
  ['CALENDAR_ENTRY_ENABLED', false, 'Allow department users to submit overtime using the calendar entry method'],
  ['SECONDARY_ADMIN_SETTINGS_ENABLED', false, 'Allow secondary administrators to access System Settings'],
  ['PRIMARY_ADMIN_ID', '', 'Protected first administrator']
];

export async function ensureDefaultSettings() {
  for (const [key, value, description] of DEFAULTS) {
    await SystemSetting.updateOne({ key }, { $setOnInsert: { key, value, description } }, { upsert: true });
  }
}

export async function getSetting(key, fallback = null) {
  const item = await SystemSetting.findOne({ key: String(key).toUpperCase() }).lean();
  return item ? item.value : fallback;
}

export async function setSetting(key, value, updatedBy = null, description = '') {
  return SystemSetting.findOneAndUpdate(
    { key: String(key).toUpperCase() },
    { $set: { value, updatedBy, ...(description ? { description } : {}) } },
    { upsert: true, new: true, runValidators: true }
  );
}
