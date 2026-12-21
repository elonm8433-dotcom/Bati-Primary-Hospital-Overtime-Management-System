# Bati Hospital Overtime System – Update Notes

## Changes in this update

1. Department-user Excel import feedback
   - When an upload includes already-approved employee rows, those rows are listed with the row number and employee name.
   - If other invalid rows also exist, the response now includes both the validation errors and the already-approved/locked row explanations.

2. Department-user PDF
   - The PDF continues to use the same approved monthly report data builder as the administrator's printable Excel report.
   - Added a bundled DejaVu Sans Latin font alongside the bundled Noto Sans Ethiopic font.
   - PDF text rendering now selects the appropriate font for Ethiopic versus Latin/numeric text so Amharic names, English text, and numbers can appear together.
   - Existing PDF page layout, column structure, and signature blocks were retained.

3. Administrator navigation
   - Replaced the administrator's horizontal top tabs with a decorative left sidebar.
   - Added Change password and Logout actions to the sidebar.
   - Kept Refresh in the top header.
   - Other user roles retain their existing navigation and header buttons.
   - On phone-sized screens, the administrator sidebar starts as an icon rail; the menu icon expands/collapses the labels.

## Validation

- Ran `node --check` against all 36 server JavaScript files; all passed.
- A full frontend build and end-to-end PDF test could not be run in this environment because npm dependency installation did not complete.

## Language selector

A full English/Amharic language selector has not been added in this update. The existing screens contain many independent labels and messages; adding a selector without translating all user-facing content would create a misleading partial translation. This should be implemented as a separate localization pass and tested across Admin, Department, and Reviewer screens.
