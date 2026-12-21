# Version 14 feature inventory and verification status

**Reference analyzed:** the uploaded `Bati_Hospital_Overtime_System_Updated_v14.zip` (Code.gs, Index.html, README.md, Diagnostics.gs and appsscript.json). The source archive contains application source code, not the live Google Sheets database or its populated XLSX export.

“Implemented” means a corresponding route/service and UI flow are present in this reconstruction. “Unit tested” means covered by the included Node test suite. Features marked “runtime verification pending” still need a live MongoDB-backed test in the user's environment.

| Version 14 feature | New application implementation | Test / verification |
|---|---|---|
| First administrator bootstrap | One-time bootstrap key, protected primary-admin marker and persisted setup-consumed setting | Runtime verification pending |
| Login and logout | JWT sign-in/out, persisted/revocable session records, active user and department checks, six-hour default session | Runtime verification pending |
| Password storage and change | bcrypt password hashes; alphanumeric validation; temporary-password change requirement | Runtime verification pending |
| Login attempt protection | Express rate limit for login/setup endpoints | Configuration present; runtime verification pending |
| Roles ADMIN / REVIEWER / DEPARTMENT | Frontend role routing and server role middleware | Route configuration present; runtime verification pending |
| Department user isolation | Department determined from authenticated user, not client department selector | Runtime verification pending |
| Visitor permission | `canAddVisitor` permission, defaults off, server-gated visitor endpoints | Runtime verification pending |
| Administrator overview dashboard | Live counts, payment totals, attention items and recent activity | Runtime verification pending |
| Department CRUD | Create, update, activate/deactivate, guarded deletion, work-mode and visitor type | Runtime verification pending |
| Employee CRUD | Create, edit name/department/salary/status, filter/search, guarded deletion | Runtime verification pending |
| User CRUD | Create/update, assign role/department/employee, activate/deactivate, delete eligible account | Runtime verification pending |
| User bulk activate/deactivate | Bulk operation protects primary admin and current account | Runtime verification pending |
| Password reset | Admin resets temporary password and forces next-login change | Runtime verification pending |
| Add Visitor setting | User management form and server authorization | Runtime verification pending |
| Monthly submission/trial reset | Admin employee/month reset operation; approved records remain locked | Runtime verification pending |
| Holiday Calendar | Ethiopian date validation, create/edit/deactivate and month-specific holiday data | Runtime verification pending |
| Ethiopian month/year display | 13 months, leap/Pagume support and Gregorian conversion helpers | Unit tested |
| Ethiopian weekend count | Derived from Ethiopian month dates and Gregorian weekdays | Unit tested for EC 2019 Tahsas anchor |
| Normal Night calculation | Three, four and eight-hour normal-night tiers | Unit tested |
| Weekend and holiday calculation | 9/15 actual hours and Version 14 weights | Unit tested |
| On-call calculation | Five on-call factors multiplied by 30%; excluded from actual-hours cap | Unit tested |
| Hourly rate and payment | Salary / 30 / 8; weighted regular plus on-call weighted hours | Unit tested |
| Monthly department limit | 450 + 9/weekend day + 9/weekday holiday, multiplied by coverage staff | Unit tested for 8-weekend and weekday/weekend holiday cases |
| Holiday input validation | Holiday category counts checked against active registered holidays | Server service present; runtime verification pending |
| Department overtime entry | Ethiopian period, active employee selection, live calculation, server preview and submit | UI/API present; runtime verification pending |
| Three submissions and history | Same monthly record is updated; history snapshots retained; approved lock and rejected resubmission path | Server service present; runtime verification pending |
| Zero-hour correction | Allowed only for an existing monthly employee record | Server service present; runtime verification pending |
| Department pending/approved/rejected report | Detailed list, source, hours/payment, submission count and rejection/correction message | UI/API present; runtime verification pending |
| Visitor entry | Visitor destination and employee selection, home/entry department linkage | UI/API present; runtime verification pending |
| Visitor monthly cap treatment | Visitor records excluded from entering department actual-hours limit | Server service present; runtime verification pending |
| Visitor home-department final report | Approved regular and visitor records aggregated to employee row | Report service present; runtime verification pending |
| Visitor department export exclusion | Visitor records excluded from visiting department's approved report and input template | Report/template service present; runtime verification pending |
| Administrator data entry | Uses canonical overtime collection and saves as approved | UI/API present; runtime verification pending |
| Reports & Approvals | Year/month/department/status/search/sort, totals, approve/reject reason/history | UI/API present; runtime verification pending |
| Primary-admin return to pending | Server rejects this action for non-primary administrators | Server middleware/service present; runtime verification pending |
| Sign Check | Exact year/month/department/employee selection; all ten category comparison | UI/API present; runtime verification pending |
| Sign Check notification | Mismatch message editable and existing record notification upserted; approval resolves it | UI/API present; runtime verification pending |
| Reviewer overview | Limited read-only dashboard | UI/API present; runtime verification pending |
| Reviewer Sign Check | Reviewer can compare and save signed totals but cannot send notification | UI/API present; runtime verification pending |
| Department Excel template | Active employees, original column keys, Ethiopian period metadata, duty/on-call fields | Workbook service present; Excel desktop inspection pending |
| Department Excel upload | Entire workbook validation before writes; name/ID/salary/holiday/workMode/limit/submission checks | Import service present; runtime verification pending |
| Admin Excel template/upload | Ten-category admin template and records saved approved | UI/API present; runtime verification pending |
| Admin bulk Excel setting | Stored in SystemSettings and read-back checked | UI/API present; runtime verification pending |
| Monthly formatted Excel PrintReport | Single PrintReport worksheet, department sections, A4 landscape, headers/totals/signature blocks | Generator present; Excel desktop inspection pending |
| Department approved PDF | Approval gate, employee aggregation, totals/signatures | PDF generator present; visual/PDF reader inspection pending |
| All Employee Payment workbook | Department-wise employee payment summary | Generator present; workbook inspection pending |
| Audit log | Canonical activity logging for key operations | Service/model present; runtime verification pending |
| Data migration | XLSX import utility for source sheet names, IDs and relationships; migration report | Code present; no data workbook supplied to test against |
| README and guides | Installation, user, admin, DB and feature inventory documentation | Files included |
| Automated tests | Formula, Ethiopian calendar, Pagume, monthly-limit test suite | Run with `npm test` |

## Known compatibility choices / limitations

1. The source ZIP did not include the live Google Sheets data workbook or original `duty excel form auto.xlsx` template. The feature migration is based on the supplied source code and README; actual historical data migration has not been performed.
2. The source README states that existing passwords are salted SHA-256 values. Those cannot be reused directly as bcrypt hashes. The migration utility therefore imports legacy users as **INACTIVE** with randomly generated inaccessible hashes; an administrator must reset each imported account before activation. It does not attempt to recover or display a password.
3. The source Version 14 All Employee Payment routine includes all records except REJECTED. This reconstruction intentionally follows that source behavior rather than silently changing it to APPROVED-only.
4. Amharic PDF glyph rendering depends on a suitable local Ethiopic font configured with `PDF_FONT_PATH`. Excel report text remains Unicode.
5. Live integration with MongoDB, browser-based role workflows, Excel desktop rendering and PDF visual layout must be verified after installation. The included automated tests cover calculation/calendar logic, not end-to-end database interactions.


## Delivery-environment verification

- `npm test`: 8 tests passed, 0 failed.
- `node --check` was run on all server, shared and test JavaScript files: passed.
- All 11 React `.jsx` files were parsed/transpiled with the installed TypeScript JSX parser: passed. This is a syntax check, not a Vite bundle.
- A Vite production build and live MongoDB/browser integration test were **not run** because npm dependency installation timed out in the execution environment and the dependencies were not available locally. Run `npm run install:all`, then `npm run build` on the Windows machine after extracting the ZIP.

## Primary Admin Data Sheet archive

The Primary Admin has a Data Sheet page that organizes overtime records by Ethiopian year and month. Year sheets and month logs appear dynamically from saved overtime records; months with no records are not created. Pagume is represented as month 13. Each monthly log groups its overtime records by department. The Primary Admin may permanently delete a monthly log or an entire year's data. Deletion removes the overtime records and associated submission history, notifications and sign-check entries, so those records are no longer available in system reports. Export and safely store any required data before deleting it. Employee deletion is possible after all monthly overtime records and their history have been deleted, subject to the existing linked-user restriction.


### Primary-admin monthly Data Sheet deletion controls
- Within a selected Ethiopian monthly log, the Primary Admin can permanently delete all overtime records for one department, or only one employee's overtime records within that department and month.
- Scoped deletions also remove matching overtime history, notifications, and sign-check data, and are reflected in reports and the monthly archive. Other departments and months are preserved. The employee master profile and linked user account are not deleted.
- Each scoped deletion requires an explicit browser confirmation.

### Employee department navigation
- Selecting a department quick-navigation button filters the employee list to that department and smoothly scrolls the page to the employee list.
