# MongoDB structure

The application uses Mongoose models and stores canonical entities separately.

| Collection | Purpose | Important relationships/indexes |
|---|---|---|
| `departments` | Name, coverage staff, active state, visitor type, work mode | Unique department name; status/type index |
| `employees` | Name, home department, salary, status | Department reference; department/status/name index; legacy ID |
| `users` | Hashed credentials, role, department/employee assignment, permissions | Unique username; role/department/status index |
| `overtimerecords` | Current canonical employee/month entry, calculated values, status, visitor metadata | Unique employee + entry department + EC year/month + visitor flag; period/status and home-department indexes |
| `overtimehistories` | Version snapshots and actions for every edit/review/reset | Record + descending version index |
| `holidays` | Official Ethiopian holiday dates | Unique Ethiopian year/month/day; active status |
| `signchecks` | Paper-signed monthly category totals and match result | Unique department + employee + Ethiopian year/month |
| `notifications` | Correction notifications connected to overtime records | Unique record; department/resolved index |
| `auditlogs` | Actor, action, entity, details, timestamps | Action and descending created-date indexes |
| `systemsettings` | Bootstrap state, limits, Excel enablement and settings | Unique setting key |
| `sessions` | Persisted JWT session identifiers and expiration; supports immediate logout/revocation | Unique JTI and TTL expiration index |

Passwords are bcrypt hashes; plaintext passwords are never stored. Employee salary and name are also snapshotted into each overtime record to preserve historical report context. Visitor overtime keeps `department` as the entering department and `homeDepartment` as the employee's actual department.

MonthlyReports, PrintReport and All Employee Payment are derived views in Version 14. In this application they are generated from current canonical records rather than maintained as a second, potentially stale copy.
