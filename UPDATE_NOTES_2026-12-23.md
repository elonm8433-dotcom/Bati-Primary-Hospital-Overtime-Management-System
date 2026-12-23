# Bati Hospital Overtime System — Update Notes (2026-12-23)

This update is based on `bati-hospital-overtime-system-updated(1).zip` from 2026-12-22. Existing application architecture, overtime formulas, database models, environment variable names, and Vercel deployment entrypoints are retained.

## Implemented changes

- Calendar employee initials now ignore the leading `ዶ/ር` title and display the first Ethiopic character after the title.
- Holiday calendar cells use a stronger green background.
- On-call calendar dates have a day-header square marker. Turning it black marks that date as a normal duty date (weekday, weekend, or holiday); leaving it white retains the on-call categories. Existing calculation factors are reused.
- On-call-only records are included in department user report data even when actual worked hours are zero.
- Selecting an employee in manual entry loads the existing month's values for editing. Submitting unchanged values returns an unchanged result and does not increment the submission count.
- Calendar submissions skip unchanged employee records and do not increment their submission count.
- Removed the intermediate confirmation step after Preview and Validate; Submit overtime appears directly.
- Admin Data Sheet search supports deletion of the exact year/month/department/employee search scope.
- Data Sheet department and employee search inputs offer matching names while typing.
- Empty department searches display a message naming the department and Ethiopian month/year.
- Approved PDF page-number footer placement was adjusted to avoid creating an otherwise empty extra page; normal content overflow continues onto additional pages.
- Overview supports Ethiopian month/year selection (defaults to current Ethiopian month/year), period counts/payment, and total approved payment for the selected year.
- Department management has name search and eight-item pagination.
- Admin navigation has separate Reports and Approvals pages. Both share period/department/employee filters. Report page contains export/print actions; Approval page contains review actions and initially collapsed department-limit, duty, and on-call records.
- Confirmation prompts used in admin actions are rendered as application dialog boxes rather than browser-native confirm prompts.
- The report query supports an optional employee filter and sorts all-department results by department by default.

## Verification

- `node --check` passed for all JavaScript files in `server`, `shared`, and `tests`.
- Automated tests: 12 passed, 0 failed.
- TypeScript compiler syntax transpilation passed for all 14 client JavaScript/JSX source files.
- Full Vite production build and MongoDB/browser integration tests were not run in this environment. The dependency installation attempt timed out before Vite was installed. Run `npm ci`, `npm run build`, `npm test`, and then manually test with the existing local `.env` before deployment.

## Security and deployment

- No `.env` file or database credentials are included.
- No dependency upgrades were intentionally made.
- `vercel.json`, `index.js`, `client/vite.config.js`, `server/app.js`, and `server/config/database.js` are unchanged from the reference ZIP.
- Do not deploy until the local production build and the manual workflows have been tested.
