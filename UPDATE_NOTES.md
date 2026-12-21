# Update notes

## Included in this update

1. **Department Excel upload rejection details**
   - If an uploaded workbook contains invalid rows and rows for employees whose monthly overtime is already approved, the department user now receives both sets of reasons.
   - The approved employee's row number and name are included, with an explanation that the row was rejected because its data is already approved.
   - No approved record is overwritten.

2. **Department PDF mixed-script font correction**
   - The department PDF continues to use the same monthly print-report data source as the administrator's printable Excel report (`getPrintReportSections`).
   - Department users can download only their own department's approved monthly records; the server derives the department from the authenticated account.
   - The PDF now uses the bundled Noto Ethiopic font for Amharic and DejaVu Sans for Latin letters, numbers, punctuation, and other ordinary characters.
   - The administrator's Excel report behavior and department-selection behavior are unchanged.
   - The PDF download setting and approval checks remain in place.

3. **Administrator-only sidebar**
   - The administrator's Overview, Departments, Employees, Users, Holiday calendar, Reports & approvals, Admin data entry, Sign check, and System settings navigation is now on a decorative left sidebar.
   - Change password and Logout are included in the administrator sidebar.
   - The Refresh button remains in the top header.
   - On phone-sized screens, the sidebar starts as an icon rail. The menu icon expands/collapses the labels. Selecting a page also collapses the menu.
   - Department and Reviewer navigation placement is unchanged.

## Not included

A complete Amharic/English language selector is not included in this update. The application has user-facing text throughout the Admin, Department, and Reviewer pages, plus validation and server-generated notifications. A selector that translates only a few labels would be incomplete and misleading. A full localization pass should translate all three role interfaces, validation messages, notifications, and relevant generated report text together.

## Deployment and validation

- Server JavaScript syntax checks passed.
- The full Vite build and live PDF generation were not verified in this environment because dependency installation did not complete.
- Preserve your existing `server/.env` file and Vercel environment variables. This update ZIP intentionally excludes `.env` files and `.git`.
