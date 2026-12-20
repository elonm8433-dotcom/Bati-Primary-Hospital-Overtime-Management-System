# Administrator guide

## Initial setup

Create the first administrator through the one-time bootstrap form. The first account is marked as the protected primary administrator. Create departments before employees and user accounts.

## Departments

Each department has a name, coverage employee count, status, overtime program and visitor classification. `ONCALL` permits all ten categories. `DUTY` permits only the five ordinary categories for department-user entry. `STATIC` departments are excluded from visitor destinations; `VISITOR` departments can be selected by authorized visitor-entry users.

Departments with linked employees, users, or overtime records cannot be permanently deleted; deactivate them instead.

## Employees and users

Employees have a full name, home department, monthly salary and active/inactive status. Employee history is preserved. Employees with overtime history or linked user accounts cannot be deleted.

Create department users with one real department and optionally a linked employee. Enable **Can Add Visitor** only when required. The visitor permission defaults to off. Reviewers are read-only and can open overview, Sign Check and permitted all-employee payment exports. Temporary passwords are reset by the administrator and must be changed by the user at next login.

## Holiday calendar

Add official holidays using Ethiopian year, month and day. The calendar validates month boundaries and Pagume leap-year lengths. The application does not guess movable holidays; administrators must maintain the list. Holiday overtime input counts are checked against holidays registered for the selected month.

## Reports and approvals

Choose Ethiopian year/month and optionally department. Search and sort employee records. Approve submitted records or reject them with a reason. The same canonical overtime record is updated, so the department report immediately reflects the decision. Only the primary administrator can return an approved record to pending. Submission history remains available from each record's History action.

Use **Reset monthly submission count** to reset a non-approved employee's submission counter for a selected Ethiopian month. This does not change overtime values and is disabled for approved records.

## Administrator data entry and Excel

Administrator data entry saves into the same overtime collection as department submissions and marks the record approved. Admin Excel templates include all ten categories and the active staff of the selected department. Admin workbook uploads are fully validated before writes and are saved as approved records. The department Excel setting affects only department-user template/upload controls; the administrator workflow remains available.

## Sign Check

Choose the Ethiopian year/month, department and employee. Enter the day totals on the signed paper form and compare all ten categories. Sign Check compares monthly totals and cannot infer exact calendar dates. On mismatch, an administrator may edit and send a correction message. Re-sending updates the existing notification. Approving the corresponding record resolves its notification.

## Exports

The printable Excel download is an XLSX workbook containing a single `PrintReport` worksheet, A4 landscape page setup, department-wise headings, employee totals and signature blocks. A department filter restricts the exported workbook to the selected department. The reviewer and administrator can download the separate All Employee Payment workbook.
