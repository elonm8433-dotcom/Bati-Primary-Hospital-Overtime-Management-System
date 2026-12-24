# Revision 7 update notes — 2026-12-24

Based on Revision 6. Existing application features and backend business rules are retained.

## Admin system settings
- Excel upload now displays its own saving indicator only while the Excel setting is being saved.
- PDF download now displays its own saving indicator only while the PDF setting is being saved.
- Saving either setting no longer makes the other setting appear to be saving or disables its unrelated control.

## Admin data sheet
- The monthly archive view now has a department search scoped to the selected Ethiopian month.
- Employee search and employee options are available when All departments is selected.
- Employee options include department names so employees with similar names can be distinguished.

## Admin responsive layout
- Sidebar is fixed flush to the left, top, and bottom edges of the viewport.
- Header and main content shift by the same sidebar width in expanded and collapsed states.
- Sidebar can expand/collapse on desktop, tablet, and phone; phone widths start collapsed.
- Sidebar navigation scrolls independently while its footer remains at the bottom.
- Responsive widths: desktop 248/68px, tablet 216/56px, small phone 200/52px (expanded/collapsed).

## Verification
- Automated tests: 13 passed, 0 failed.
- Production build: not verified in this packaging environment because dependency installation timed out. Run `npm ci` and `npm run build` locally before deployment.
