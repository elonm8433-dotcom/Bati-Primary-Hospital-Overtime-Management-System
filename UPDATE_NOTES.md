# Bati Hospital Overtime System — Update 2

This update includes:

- Smooth scrolling to the department, employee, and user edit forms when an Edit action is selected.
- Employee lists grouped by department, department employee totals, and a left-side department quick-navigation panel.
- Clear MATCHED / MISMATCHED result panels in Sign Check.
- Primary administrators can return both rejected and approved records to Pending; the action is retained in submission history.
- The All Employee Payment workbook includes an Approval Status column at the far right. For an employee with multiple monthly records, status is shown as Pending if any record is pending, otherwise Rejected if any record is rejected, otherwise Approved. Rejected records are excluded from the payment totals.
- Department Excel upload control and monthly submission-count reset are together in the new System settings tab. Employee search is available for count reset.
- The duplicate dashboard Change password buttons are removed. The header action remains, and the password form has a Cancel button when the change is optional.
- Amharic PDF output now requires and embeds an Ethiopic-capable TrueType font. Windows Nyala, Ebrima, and Noto Sans Ethiopic paths are checked. Configure `PDF_FONT_PATH` in `server/.env` if the font is installed elsewhere.
- Department notifications and rejection reasons are displayed in a separate section above the report table rather than in employee rows.
- The submission confirmation card displays employee name, total overtime hours, and total payment before the final Submit overtime action.
- Submission counts are displayed as `1/3`, `2/3`, and `3/3`.
- Visitor overtime entry is available only through the top Add Visitor tab; the regular entry tab remains for the user's own department employees.

## Validation performed

- All 8 existing automated business-rule tests pass.
- JavaScript server/shared files pass Node syntax checks.
- React JSX source files pass TypeScript JSX syntax parsing.
- Relative source imports were checked; no missing relative imports were found.

A full Vite production build and live MongoDB/browser integration test were not run in this environment. Preserve your existing `server/.env` when moving to this update; it contains your database connection and secret configuration.

# Bati Hospital Overtime System — Update 3

This update includes:

- Excel imports now skip monthly employee records that are already APPROVED and return a clear row/name message identifying each skipped employee. Other valid rows in the same workbook continue to import.
- Employees with zero overtime values are retained as monthly records and their submission count is incremented, including employees with no prior record for the selected month.
- Import results report both the number of imported records and the number/list of already-approved rows skipped. Other invalid rows (such as mismatched employee IDs, salary/name changes, invalid day counts, or exhausted submission counts) still block the upload for correction.
- Added an administrator PDF-download control in System Settings. Disabling it hides the department user's PDF button and blocks direct PDF requests; enabling it restores access.
- Bundled Noto Sans Ethiopic for the existing Amharic/English PDF layout. The PDF table layout and formatting code remain unchanged; the font is now resolved from `server/fonts/` so it is available on Vercel/Linux without a Windows font path.
- Added Vercel file inclusion for the bundled Ethiopic font.
- Fixed browser file downloads by delaying Blob URL cleanup so the browser can start saving generated Excel and PDF files.
- Removed the extra department-page refresh controls. The single Refresh action in the top application header reloads the full department page and report data.
- Configured Express to trust the Vercel proxy hop so forwarded client IP headers work with the login rate limiter.

## Validation performed for Update 3

- All 8 existing automated business-rule tests pass.
- Updated server JavaScript files pass Node syntax checks.
- A full Vite production build and live MongoDB/Vercel integration test could not be run in this environment because npm package registry access was unavailable.
- `server/.env`, `.git`, generated frontend output, and dependency folders are excluded from the delivery ZIP. Keep your existing Vercel environment variables unchanged when deploying.
