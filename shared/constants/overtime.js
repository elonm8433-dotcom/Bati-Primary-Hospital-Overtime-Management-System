export const APP_NAME = 'Bati Hospital Overtime Management System';
export const MAX_SUBMISSIONS = 3;
export const ETHIOPIAN_MONTHS = [
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
  'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ'
];
export const OVERTIME_CATEGORIES = [
  { key: 'NormalNight', label: 'Normal Night', amharic: 'መደበኛ ሌሊት', hours: [3, 4, 8], multiplier: [1, 1.25, 1.5] },
  { key: 'WeekendDay', label: 'Weekend Day', amharic: 'ቅዳሜ/እሁድ ቀን', hours: [9], multiplier: [2] },
  { key: 'WeekendNight', label: 'Weekend Night', amharic: 'ቅዳሜ/እሁድ ሌሊት', hours: [15], multiplier: [2] },
  { key: 'HolidayDay', label: 'Holiday Day', amharic: 'የበዓል ቀን', hours: [9], multiplier: [2.5] },
  { key: 'HolidayNight', label: 'Holiday Night', amharic: 'የበዓል ሌሊት', hours: [15], multiplier: [2.5] },
  { key: 'NormalNightOnCall', label: 'Normal Night On-call', amharic: 'መደበኛ ሌሊት ተጠባባቂ', onCall: true, baseFactor: 20, onCallRate: 0.30 },
  { key: 'WeekendDayOnCall', label: 'Weekend Day On-call', amharic: 'ቅዳሜ/እሁድ ቀን ተጠባባቂ', onCall: true, baseFactor: 18, onCallRate: 0.30 },
  { key: 'WeekendNightOnCall', label: 'Weekend Night On-call', amharic: 'ቅዳሜ/እሁድ ሌሊት ተጠባባቂ', onCall: true, baseFactor: 30, onCallRate: 0.30 },
  { key: 'HolidayDayOnCall', label: 'Holiday Day On-call', amharic: 'የበዓል ቀን ተጠባባቂ', onCall: true, baseFactor: 22.5, onCallRate: 0.30 },
  { key: 'HolidayNightOnCall', label: 'Holiday Night On-call', amharic: 'የበዓል ሌሊት ተጠባባቂ', onCall: true, baseFactor: 37.5, onCallRate: 0.30 }
];
export const OVERTIME_KEYS = OVERTIME_CATEGORIES.map((x) => x.key);
export const ON_CALL_KEYS = OVERTIME_CATEGORIES.filter((x) => x.onCall).map((x) => x.key);
export const HOLIDAY_KEYS = ['HolidayDay', 'HolidayNight', 'HolidayDayOnCall', 'HolidayNightOnCall'];
export const STATUSES = { SUBMITTED: 'SUBMITTED', APPROVED: 'APPROVED', REJECTED: 'REJECTED' };
export const ROLES = { ADMIN: 'ADMIN', REVIEWER: 'REVIEWER', DEPARTMENT: 'DEPARTMENT' };
