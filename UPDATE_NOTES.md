# Update notes

## Included in this update

1. **Department Excel upload rejection details**
   - If an uploaded workbook contains invalid rows and rows for employees whose monthly overtime is already approved, the department user now receives both sets of reasons.
   - The department screen now displays the full rejected-row details after refresh, instead of clearing the notification.
   - When every row is already approved, it explicitly says that no rows were uploaded. When approved and eligible rows are mixed, approved rows are skipped while pending/new eligible rows are submitted.
   - No approved record is overwritten.

2. **Department PDF mixed-script font correction**
   - The department PDF continues to use the same monthly print-report data source as the administrator's printable Excel report (`getPrintReportSections`).
   - Department users can download only their own department's approved monthly records; the server derives the department from the authenticated account.
   - The PDF uses the same print headers, employee rows, totals, and report source as the administrator's Excel print sheet.
   - Numeric values are formatted to two decimal places like Excel, fit to the cell width, and no longer use long raw floating-point strings that can spill across borders.
   - The PDF table has clearer header/total shading, alternating rows, repeat headers on new pages, and page numbers.
   - The PDF uses the bundled Noto Ethiopic font for Amharic and DejaVu Sans for Latin letters, numbers, punctuation, and other ordinary characters.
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

- Server and client JavaScript syntax checks were run after the changes.
- The full Vite build and live PDF generation still need to be verified in your project environment before deployment.
- Preserve your existing `server/.env` file and Vercel environment variables. This update ZIP intentionally excludes `.env` files and `.git`.

## Vercel static asset deployment fix
- `vercel.json` now explicitly runs `npm run build` at the repository root and publishes the root `public/` directory.
- This matches `client/vite.config.js`, which writes the Vite build to `../public`.
- The `public/` folder is ignored by Git, so the Vercel build must generate it on every deployment.
- The Express function and bundled PDF fonts configuration are retained.



## Vercel deployment correction (v6)
- Removed `outputDirectory: public` because the deployment entrypoint is the root Express `index.js`, not a JavaScript file inside `public`.
- Kept the Vite build command and included `public/**` plus `server/fonts/**` in the Express function bundle so Express can serve frontend assets and PDF fonts.
- Added the stable production URL `https://bati-primary-hospital-overtime-mana-navy.vercel.app` to the explicit CORS allowlist. Preview deployment matching remains enabled.

- Vercel Express serves generated files in `public/` automatically through its CDN; `public/` is not set as the Output Directory. The Express function only explicitly includes the PDF font files.

## Primary administrator Data Sheet archive and admin navigation update

- Added a **Data Sheet** page visible only to the Primary Admin account. The server independently enforces this permission for every archive endpoint.
- Ethiopian year sheets and their month logs are generated from actual overtime records. Empty months are not created; Pagume (ጳጉሜ) is month 13.
- Each month log displays all overtime records grouped by department, including employee snapshot, approval status, hours, payment and entering username.
- Primary Admin can permanently delete one month log or an entire Ethiopian year. Associated overtime records, submission history, notifications and sign-check rows are deleted. Because reports read from the same overtime records collection, deleted rows no longer appear in reports. Download and preserve required records before deletion; this action cannot be undone.
- Employee deletion becomes available again after the employee's overtime records and their histories have been removed from all monthly logs, provided the employee is not still linked to a user account.
- Added a collapse/expand control for the Admin sidebar on desktop and tablet as well as the existing mobile behavior.
- Changed the Employee page department selector to a non-sticky, two-column grid at all screen sizes. It remains fully scrollable even when a department is selected.
- The Vercel configuration (`vercel.json`), Vercel entrypoint (`index.js`), and CORS setup (`server/app.js`) were kept unchanged from the V6 deployment-fix baseline.


## V8 additions
- Added Primary Admin-only deletion of all records for one department within a selected monthly Data Sheet log.
- Added Primary Admin-only deletion of one employee's records within a selected department and month, preserving their employee profile and all other months.
- Scoped deletion cleans matching overtime history, notifications, and sign-check entries.
- Department quick-navigation buttons now filter the selected department and smoothly scroll to the employee list.
- No Vercel configuration or deployment files were changed.
