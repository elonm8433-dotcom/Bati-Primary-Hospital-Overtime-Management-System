# Windows installation (VS Code)

## Requirements

- Windows 10 or 11
- Node.js 20 LTS or newer, including npm
- MongoDB Community Server (local) or a MongoDB Atlas connection string
- Visual Studio Code

## 1. Extract and open the project

Extract `Bati_Hospital_Overtime_React_Express_MongoDB.zip`. Open the extracted `bati-hospital-overtime-system` folder in VS Code (`File -> Open Folder`).

Open the VS Code terminal and confirm Node/npm:

```powershell
node --version
npm --version
```

## 2. Configure the environment

From the project root:

```powershell
Copy-Item .env.example server\.env
```

Edit `server\.env` and set unique values for `JWT_SECRET` and `BOOTSTRAP_KEY`. Both should be random secrets at least 32 characters long. Do not share them or commit `server/.env` to Git.

Example of generating a random string in PowerShell:

```powershell
-join ((1..48) | ForEach-Object { [char](Get-Random -Minimum 33 -Maximum 127) })
```

Run it twice and place one value in `JWT_SECRET` and the other in `BOOTSTRAP_KEY`. Keep the bootstrap key available for the one-time first-admin creation screen.

## 3. Start MongoDB

### Local MongoDB Community Server

Install MongoDB Community Server and make sure the Windows service is running. In an elevated PowerShell terminal:

```powershell
Get-Service MongoDB
Start-Service MongoDB
```

The default connection string in `.env.example` is:

```text
mongodb://127.0.0.1:27017/bati_hospital_overtime
```

If MongoDB is installed without a Windows service, create a data folder and start `mongod` using the data path configured in your installation. Keep that terminal open.

### MongoDB Atlas

Create a database and user in MongoDB Atlas, allow the workstation's IP address in Network Access, and copy the application connection URI into `MONGODB_URI`. URL-encode special characters in the database password.

## 4. Install dependencies

From the project root:

```powershell
npm run install:all
```

## 5. Start in development

```powershell
npm run dev
```

Open `http://localhost:5173`. The Vite development server proxies `/api` requests to Express at `http://localhost:5000`.

## 6. Create the first administrator

On the first visit, the system displays **First administrator setup**. Enter the username, a password containing letters and numbers, and the one-time `BOOTSTRAP_KEY` from `server/.env`. The first administrator is protected from deletion/deactivation. There are no pre-created default credentials.

After setup, sign in. Create departments first, then employees, then department/reviewer user accounts. Reset passwords are temporary and require the account holder to change them at next login.

## 7. Production build and run

```powershell
npm run build
npm start
```

Open `http://localhost:5000`. The Express server serves the built React frontend from `client/dist`.

## 8. Optional Amharic PDF font

For the best Amharic PDF output, configure `PDF_FONT_PATH` in `server/.env` to a TrueType font that contains Ethiopic glyphs and is licensed for your use. Excel exports preserve the Amharic text as workbook text. PDF font support depends on the selected font file.

## Common issues

- **MongoDB connection refused:** start the MongoDB service and verify `MONGODB_URI`.
- **JWT_SECRET error:** use a random secret of at least 32 characters.
- **First administrator setup unavailable:** the setup is one-time. Sign in using the existing primary admin; do not reset the database.
- **Port already in use:** change `PORT` for the API or `server.port` in `client/vite.config.js`.
- **PDF Amharic characters show as boxes:** set a supported Ethiopic font in `PDF_FONT_PATH`.


### Amharic PDF font setup

The approved monthly PDF embeds an Ethiopic-capable TrueType font so Amharic text is not rendered as square boxes. On Windows, the application checks common font files such as `C:/Windows/Fonts/nyala.ttf` and `C:/Windows/Fonts/ebrima.ttf`. If neither exists, install an Ethiopic font (for example Noto Sans Ethiopic) and set its full path in `server/.env`:

```env
PDF_FONT_PATH=C:/Windows/Fonts/nyala.ttf
```

Restart the API server after changing this setting. If no Ethiopic font is available, PDF generation now reports a clear configuration error instead of producing an unreadable Amharic PDF.
