# Revision 3 notes

Use this ZIP as a separate test copy. Copy your private `server/.env` from the current project into the extracted `server` folder. Do not share that file.

From the project root in PowerShell:

```powershell
npm ci
npm run build
npm test
npm run dev
```

Open `http://localhost:5173/`. Test manual prefill for pending/rejected records, approved-record locking, unchanged submission counts, calendar blank-on-reopen behavior, on-call normal-day markers, approval/report separation, and the management-summary Excel download.

No GitHub push or Vercel deployment has been performed. Review and test this ZIP first.
