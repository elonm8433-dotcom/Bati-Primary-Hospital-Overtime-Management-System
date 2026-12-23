# Bati Hospital Overtime System — Revision 3

Base: Revision 2 ZIP (`bati-hospital-overtime-system-updated-2026-12-23-r2.zip`). Existing architecture, Vercel configuration, environment variable names, and stored overtime records are retained.

## Requested updates in this revision

- Calendar entry starts blank whenever reopened; saved calendar selections are intentionally not repopulated in the calendar UI.
- On-call calendar has a small day marker above each date. Selecting it turns the marker black and maps that date's selected employee shifts to normal duty categories (weekday, weekend, or holiday as appropriate). Unmarked dates continue to map to on-call categories.
- Manual entry preloads an employee's existing month values when the record is not approved. Approved records remain locked and their saved input values are not loaded into the editable form.
- Submitting unchanged manual overtime values does not increment the submission count. A changed value continues through the normal validation and submission flow.
- Removed the intermediate manual-entry confirmation stage: after Preview and validate, the Submit overtime action appears directly.
- Department reports include records with zero actual hours, so on-call-only records remain visible with their statuses.
- Department reporting period shows one combined holiday count for weekday and weekend holidays.
- Admin navigation separates Approval and Reports. Both pages have Ethiopian year, month, department, employee, status and search filters.
- Approval page has collapsed department-limit totals, plus separately collapsed duty and on-call records. Duty tables omit on-call columns; on-call tables show all ten overtime categories.
- All-department approval records default to department ordering.
- Reports page includes printable Excel, all-employee payment, and a new Monthly Management Summary view/download. The management workbook reports staff and record counts, status counts, actual/weighted hours, and payment totals by status for each department.
- Overview page defaults to the current Ethiopian month/year, supports changing both, refreshes selected-period data, and shows approved yearly paid payment.
- Department administration includes search and previous/next pagination.
- Employee name input offers autocomplete suggestions constrained by the selected department.
- Data Sheet search results now include row-level deletion actions.
- Destructive actions and user status changes use in-app confirmation dialogs instead of browser `window.confirm` dialogs.
- Existing doctor-prefix initial handling, stronger holiday coloring, calendar submit confirmation, calendar validation notice placement, PDF pagination behavior, sidebar layout, and earlier Revision 2 changes are retained.

## Validation

- Server JavaScript syntax checks passed for the changed server files.
- Automated test suite: 12 passed, 0 failed.
- Added a test for on-call calendar normal-day markers.
- ZIP integrity will be checked after packaging.
- A Vite production build could not be run in the packaging environment because `npm ci` did not complete before the environment timeout and the Vite executable was therefore unavailable. Run `npm ci` and `npm run build` locally before accepting the revision.

## Important behavior

- Calendar UI deliberately does not restore previous selections when reopened, as requested.
- Manual entry restores only non-approved existing values. Approved records are locked and their values are not exposed in the editable fields.
- No-change manual submissions retain the existing submission count.
- No GitHub push or Vercel deployment has been performed.
