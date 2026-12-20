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
