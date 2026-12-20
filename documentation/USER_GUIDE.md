# Department user guide

## Login and account security

Choose the assigned department in the login form. A department account is rejected if the chosen department does not match its server-side assignment. If an administrator has reset your password, change it before opening other pages.

## Ethiopian period and entry

Select the Ethiopian year and month. The page displays the monthly weekend count, registered weekday holidays, department baseline, monthly limit, used hours and remaining hours. Select an employee from your department; the employee's salary is loaded from the database.

Enter the overtime day totals in the original ten categories. The application continuously calculates regular actual hours, weighted regular hours, on-call weighted hours, hourly rate and total ETB payment. Press **Preview and validate** to run the server-side calculation and limit/holiday validation. Review the totals, then confirm submission.

A new employee/month record requires a nonzero overtime value. Each monthly record supports three submissions. A second or third submission updates the same current record while retaining the previous values in OvertimeHistory. Approved records are locked. Rejected records can be corrected and resubmitted while submissions remain. Zero-hour correction is permitted only when a monthly record already exists.

## Visitor overtime

Only accounts with **Can Add Visitor** enabled see Add Visitor. Select a department that the administrator classified as `VISITOR`, then choose one of its active employees. The entering department and employee's home department are stored separately. Visitor entries do not use the entering department's monthly limit. On the home department side, approved visitor records are included in the final printable employee row. Visitor records are listed separately in the detailed report.

## Report and approval status

The Report tab shows own-department entries and visitor entries relevant to the current department. Statuses are Pending, Approved and Rejected. A rejection reason or administrator correction notification appears in the report. Refresh the selected month to retrieve updated decisions. Approved records are read-only for department users.

## Excel and PDF

The administrator can disable the department Excel workflow globally. When enabled, download the current month's department template, enter overtime values beside the registered employees, and upload it. Do not alter employee names, IDs or salary values. The server validates the entire workbook before making changes. Visitor employees are not included in this template and visitor data cannot be imported.

The monthly PDF download becomes available only when all applicable nonzero regular and visitor records for the home department/month are approved. The visitor department's PDF excludes visitor employees.
