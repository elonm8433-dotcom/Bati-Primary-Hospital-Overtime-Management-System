# Calendar-based department overtime entry

The primary or an authorized secondary administrator can enable **Department calendar entry** in System Settings. The setting is disabled by default to protect existing department workflows.

When enabled, a department user sees a calendar-entry option beside the existing manual-entry workflow. The calendar uses the selected Ethiopian year and month, including the correct number of days in Pagume. Weekends are derived from the Ethiopian calendar; holidays are read from the administrator's active holiday calendar.

- Normal weekdays have one selectable cell per employee (normal night / normal on-call night).
- Weekend and configured holiday dates have separate day and night cells.
- A selected cell is highlighted and displays the first character of the employee's name.
- Department coverage is enforced independently for each date and shift. Weekend/holiday day and night coverage are independent.
- Visitor employees are not available in the calendar. They continue to use Add Visitor.
- Submitting the calendar creates or updates the existing monthly overtime records, uses the existing overtime calculation rules, and places records in the normal approval/report workflow.

## On-duty and on-call departments

The calendar selects its behavior from the department's existing `workMode`:

- `DUTY`: normal night, weekend day/night, and holiday day/night are mapped to the existing on-duty overtime fields.
- `ONCALL`: normal on-call night, weekend on-call day/night, and holiday on-call day/night are mapped to the existing on-call fields. The existing 30% on-call calculation remains unchanged.

No new database collection or required schema migration is introduced. Calendar enablement and secondary administrator settings access are stored as additive `SystemSetting` records.
