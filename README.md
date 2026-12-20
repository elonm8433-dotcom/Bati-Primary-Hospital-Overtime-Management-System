# Bati Primary Hospital Overtime Management System

Standalone React + Express + MongoDB reconstruction of the supplied Google Apps Script Version 14 source.

## Stack

- React 18 and Vite
- Node.js and Express
- MongoDB and Mongoose
- JWT sessions and bcrypt password hashes
- ExcelJS formatted XLSX templates/reports/imports
- PDFKit monthly PDF reports
- Shared Ethiopian calendar and Version 14 overtime calculation modules

## Quick start on Windows

1. Install Node.js 20+ and MongoDB Community Server (or prepare an Atlas URI).
2. Extract this ZIP and open `bati-hospital-overtime-system` in VS Code.
3. In PowerShell, run:

```powershell
Copy-Item .env.example server\.env
```

4. Edit `server\.env`; set `MONGODB_URI`, `JWT_SECRET` (at least 32 random characters) and `BOOTSTRAP_KEY` (at least 32 random characters).
5. Start MongoDB.
6. Install and run:

```powershell
npm run install:all
npm run dev
```

7. Open `http://localhost:5173`. The first screen guides you through one-time first-administrator setup using `BOOTSTRAP_KEY`.

Detailed steps are in [`documentation/INSTALLATION.md`](documentation/INSTALLATION.md).

## Useful commands

```powershell
npm run dev        # Express API and Vite frontend
npm run build      # Production React build
npm start          # Production Express server; serves client/dist
npm test           # Shared business-rule and Ethiopian calendar tests
```

## Project map

- `client/` — role-aware React pages, common components and styles
- `server/` — Express API, security middleware, Mongoose models and service modules
- `shared/` — Version 14 calculations, categories, Ethiopian calendar
- `tests/` — automated business-rule tests
- `documentation/` — install guides, database map and feature comparison

## Roles and first setup

The initial bootstrap flow creates one protected primary administrator. Administrators create departments, employees and accounts. The roles are `ADMIN`, `REVIEWER`, and `DEPARTMENT`. No default username/password is embedded in the project.

## Historical data migration

The supplied Version 14 source ZIP contains the application source, not the Google Sheets database. After first administrator setup, export the populated Google Sheets database to an XLSX workbook with original sheet names and header rows, then run:

```powershell
npm run migrate:legacy -- "C:\path\to\Version14_Data_Export.xlsx"
```

A JSON report is created next to the input workbook. See `documentation/SYSTEM_FEATURES.md` for the password migration and other limitations.

## Security notes

- Passwords are hashed; there is no administrator password-view function.
- Department scope, roles, visitor permission and calculations are checked server-side.
- Keep `server/.env` private and restrict MongoDB network access.
- Back up the MongoDB database regularly.

## Documentation

- `documentation/INSTALLATION.md`
- `documentation/USER_GUIDE.md`
- `documentation/ADMIN_GUIDE.md`
- `documentation/DATABASE_STRUCTURE.md`
- `documentation/SYSTEM_FEATURES.md`
