import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPrintReportSections, getAllEmployeePaymentRows } from './reportService.js';
import { Department, Employee, OvertimeRecord } from '../models/index.js';
import { ETHIOPIAN_MONTHS } from '../../shared/constants/overtime.js';
import AppError from '../utils/AppError.js';

const PRINT_HEADERS = [
  'No', 'Employee Name', 'Salary', 'Normal Night 3h', 'Normal Night 4h', 'Normal Night 8h',
  'Weekend Day Hours', 'Weekend Night Hours', 'Holiday Day Hours', 'Holiday Night Hours',
  'Actual Hours', 'Weighted Hours', 'Hourly Rate', 'On-call Weighted Hours', 'Total Payment', 'Sign', 'Remark'
];
const AMHARIC_TITLE = (year) => `የባቲ መጀመሪያ ደረጃ ሆስፒታል የትርፍ ሰዓት ማስተላለፊያ ቅጽ(${year})`;
const money = (value) => Number(value || 0);

function setPrintOptions(worksheet, lastRow) {
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.15, footer: 0.15 }
  };
  worksheet.views = [];
  worksheet.properties = { defaultRowHeight: 20 };
  worksheet.pageSetup.printArea = `A1:Q${Math.max(1, lastRow)}`;
  worksheet.pageSetup.horizontalCentered = true;
  worksheet.pageSetup.showGridLines = false;
}

function applyTableBorder(row) {
  row.eachCell((cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF64748B' } },
      left: { style: 'thin', color: { argb: 'FF64748B' } },
      bottom: { style: 'thin', color: { argb: 'FF64748B' } },
      right: { style: 'thin', color: { argb: 'FF64748B' } }
    };
    cell.alignment = { vertical: 'middle', wrapText: true, horizontal: 'center' };
  });
}

function employeePrintRow(employee, index) {
  const x = employee.inputs;
  return [
    index + 1, employee.employeeName, money(employee.salary),
    money(x.NormalNight * 3), money(x.NormalNight * 4), money(x.NormalNight * 8),
    money(x.WeekendDay * 9), money(x.WeekendNight * 15), money(x.HolidayDay * 9), money(x.HolidayNight * 15),
    money(employee.actualHours), money(employee.weightedHours), money(employee.hourlyRate),
    money(employee.onCallWeightedHours), money(employee.totalPayment), '', ''
  ];
}

function departmentTotals(employees) {
  return employees.reduce((a, e) => {
    const x = e.inputs;
    a[0] += x.NormalNight * 3; a[1] += x.NormalNight * 4; a[2] += x.NormalNight * 8;
    a[3] += x.WeekendDay * 9; a[4] += x.WeekendNight * 15;
    a[5] += x.HolidayDay * 9; a[6] += x.HolidayNight * 15;
    a[7] += e.actualHours; a[8] += e.weightedHours;
    a[9] += e.onCallWeightedHours; a[10] += e.totalPayment;
    return a;
  }, Array(11).fill(0));
}

function appendSignatureBlocks(worksheet, rowNumber) {
  const blocks = [
    { start: 1, end: 4, label: 'ያረጋገጠው ኬዝ ቲም' },
    { start: 5, end: 8, label: 'SBFR ቲም' },
    { start: 9, end: 12, label: 'ያጸደቀው የፈውስ ህክምና የስራ ሂደት' },
    { start: 13, end: 17, label: 'ስራ አስኪያጅ' }
  ];
  for (const block of blocks) {
    worksheet.mergeCells(rowNumber, block.start, rowNumber, block.end);
    const title = worksheet.getCell(rowNumber, block.start);
    title.value = block.label;
    title.font = { bold: true, size: 10 };
    title.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    worksheet.mergeCells(rowNumber + 1, block.start, rowNumber + 1, block.end);
    worksheet.getCell(rowNumber + 1, block.start).value = 'ስም __________________________';
    worksheet.mergeCells(rowNumber + 2, block.start, rowNumber + 2, block.end);
    worksheet.getCell(rowNumber + 2, block.start).value = 'ፊርማ ________________________';
    for (let r = rowNumber; r <= rowNumber + 2; r += 1) {
      for (let c = block.start; c <= block.end; c += 1) {
        worksheet.getCell(r, c).border = {
          top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
          left: { style: c === block.start ? 'thin' : undefined, color: { argb: 'FF94A3B8' } },
          right: { style: c === block.end ? 'thin' : undefined, color: { argb: 'FF94A3B8' } }
        };
      }
    }
  }
  worksheet.getRow(rowNumber).height = 24;
  worksheet.getRow(rowNumber + 1).height = 22;
  worksheet.getRow(rowNumber + 2).height = 22;
  return rowNumber + 4;
}

export async function createPrintReportWorkbook(year, month, departmentId = '') {
  const sections = await getPrintReportSections(year, month, departmentId);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bati Primary Hospital';
  workbook.subject = `Approved overtime report ${year}/${month}`;
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet('PrintReport', { properties: { defaultRowHeight: 20 } });
  worksheet.columns = [
    { width: 5 }, { width: 22 }, { width: 11 }, { width: 8 }, { width: 8 }, { width: 8 },
    { width: 9 }, { width: 9 }, { width: 9 }, { width: 9 }, { width: 9 }, { width: 10 },
    { width: 10 }, { width: 10 }, { width: 11 }, { width: 12 }, { width: 12 }
  ];
  worksheet.mergeCells(1, 1, 1, 17);
  worksheet.getCell('A1').value = AMHARIC_TITLE(year);
  worksheet.getCell('A1').font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  worksheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
  worksheet.getRow(1).height = 34;
  worksheet.getCell('A2').value = `ወር: ${ETHIOPIAN_MONTHS[Number(month) - 1]} (${year}/${month})`;
  worksheet.getCell('A2').font = { bold: true, size: 11 };
  let row = 4;

  for (const section of sections) {
    worksheet.mergeCells(row, 1, row, 17);
    const heading = worksheet.getCell(row, 1);
    heading.value = `${AMHARIC_TITLE(year)} — ${section.department.name} — ${ETHIOPIAN_MONTHS[Number(month) - 1]}`;
    heading.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    heading.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    heading.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
    worksheet.getRow(row).height = 30;
    row += 1;

    const header = worksheet.addRow(PRINT_HEADERS.map((h) => h.replace(/\s+/g, '\n')));
    header.height = 62;
    header.eachCell((cell) => {
      cell.font = { bold: true, size: 9 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    applyTableBorder(header);

    section.employees.forEach((employee, index) => {
      const dataRow = worksheet.addRow(employeePrintRow(employee, index));
      dataRow.height = 22;
      applyTableBorder(dataRow);
      for (let c = 3; c <= 15; c += 1) dataRow.getCell(c).numFmt = '#,##0.00';
      dataRow.getCell(1).numFmt = '0';
    });

    const total = departmentTotals(section.employees);
    const totalRow = worksheet.addRow(['', 'DEPARTMENT TOTAL', '', ...total.slice(0, 7), total[7], total[8], '', total[9], total[10], '', '']);
    totalRow.font = { bold: true };
    totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    totalRow.height = 23;
    applyTableBorder(totalRow);
    for (let c = 4; c <= 15; c += 1) totalRow.getCell(c).numFmt = '#,##0.00';
    row = worksheet.lastRow.number + 2;
    row = appendSignatureBlocks(worksheet, row);
    row += 1;
  }

  if (!sections.length) {
    worksheet.mergeCells(row, 1, row, 17);
    worksheet.getCell(row, 1).value = 'No approved monthly report rows for the selected month.';
    worksheet.getCell(row, 1).font = { italic: true, color: { argb: 'FF64748B' } };
    row += 1;
  }
  setPrintOptions(worksheet, row);
  return workbook;
}

export async function createMonthlyReportXlsx(year, month, departmentId = '') {
  const workbook = await createPrintReportWorkbook(Number(year), Number(month), departmentId);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function createDepartmentTemplateXlsx(department, employees, year, month, admin = false) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Overtime Entry');
  if (admin) {
    const headers = ['No', 'Employee ID', 'Employee Name', 'Monthly Salary', 'NormalNight', 'WeekendDay', 'WeekendNight', 'HolidayDay', 'HolidayNight', 'NormalNightOnCall', 'WeekendDayOnCall', 'WeekendNightOnCall', 'HolidayDayOnCall', 'HolidayNightOnCall'];
    sheet.addRow(headers);
    employees.forEach((e, index) => sheet.addRow([index + 1, String(e._id), e.fullName, e.monthlySalary, ...Array(10).fill(0)]));
    sheet.columns = [{ width: 7 }, { width: 22 }, { width: 30 }, { width: 16 }, ...Array(10).fill({ width: 17 })];
  } else {
    const onCall = department.workMode !== 'DUTY';
    const keys = ['NormalNight', 'WeekendDay', 'WeekendNight', 'HolidayDay', 'HolidayNight', ...(onCall ? ['NormalNightOnCall', 'WeekendDayOnCall', 'WeekendNightOnCall', 'HolidayDayOnCall', 'HolidayNightOnCall'] : [])];
    sheet.addRow(['BATI HOSPITAL OVERTIME ENTRY TEMPLATE']);
    sheet.addRow([`Department: ${department.name}`]);
    sheet.addRow([`Period: ${year}/${month} E.C.`]);
    sheet.addRow(['IMPORTANT: Do not edit Employee Name, Monthly Salary or Employee ID. Contact the administrator if name or salary has changed. Enter day counts only in the overtime columns.']);
    sheet.addRow([]);
    sheet.addRow(['No', 'Employee Name', 'Monthly Salary', 'Employee ID', ...keys]);
    employees.forEach((e, index) => sheet.addRow([index + 1, e.fullName, e.monthlySalary, String(e._id), ...keys.map(() => 0)]));
    sheet.columns = [{ width: 7 }, { width: 30 }, { width: 18 }, { width: 20, hidden: true }, ...keys.map(() => ({ width: 18 }))];
    sheet.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6 + employees.length, column: 4 + keys.length } };
    sheet.views = [{ state: 'frozen', xSplit: 4, ySplit: 6 }];
    sheet.getCell('A1').font = { bold: true, size: 15 };
    sheet.getCell('A4').font = { italic: true, color: { argb: 'FF9A3412' } };
    sheet.mergeCells(1, 1, 1, 4 + keys.length);
    sheet.mergeCells(2, 1, 2, 4 + keys.length);
    sheet.mergeCells(3, 1, 3, 4 + keys.length);
    sheet.mergeCells(4, 1, 4, 4 + keys.length);
    const header = sheet.getRow(6);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
    header.alignment = { wrapText: true, horizontal: 'center', vertical: 'middle' };
    header.height = 48;
  }
  sheet.eachRow((row, rowNumber) => {
    if (admin && rowNumber === 1) {
      row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
    }
    if (rowNumber > (admin ? 1 : 6)) row.eachCell((cell) => { cell.alignment = { vertical: 'middle', wrapText: true }; });
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}


export async function createAdminManagementSummaryXlsx(year, month, departmentId = '') {
  const [departments, employees, records] = await Promise.all([
    Department.find({ status: 'ACTIVE', ...(departmentId ? { _id: departmentId } : {}) }).sort({ name: 1 }).lean(),
    Employee.find({ status: 'ACTIVE' }).lean(),
    OvertimeRecord.find({ ethiopianYear: Number(year), ethiopianMonth: Number(month) }).lean()
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bati Primary Hospital';
  workbook.subject = `Monthly management summary ${year}/${month}`;
  const sheet = workbook.addWorksheet('Management Summary');
  sheet.addRow([`BATI PRIMARY HOSPITAL — MONTHLY OVERTIME MANAGEMENT SUMMARY`]);
  sheet.addRow([`Ethiopian period: ${year}/${month} · ${ETHIOPIAN_MONTHS[Number(month) - 1]}`]);
  sheet.addRow([]);
  sheet.addRow(['Department', 'Active employees', 'Records', 'Pending', 'Approved', 'Rejected', 'Actual hours', 'Weighted hours', 'Pending payment (ETB)', 'Approved payment (ETB)', 'Rejected payment (ETB)']);
  const totals = { employees: 0, records: 0, pending: 0, approved: 0, rejected: 0, actual: 0, weighted: 0, pendingPay: 0, approvedPay: 0, rejectedPay: 0 };
  for (const department of departments) {
    const deptEmployees = employees.filter((e) => String(e.department) === String(department._id));
    const deptRecords = records.filter((r) => (!r.isVisitor && String(r.department) === String(department._id)) || (r.isVisitor && String(r.homeDepartment) === String(department._id)));
    const count = (status) => deptRecords.filter((r) => r.status === status).length;
    const sum = (status, field) => deptRecords.filter((r) => !status || r.status === status).reduce((n, r) => n + Number(r[field] || 0), 0);
    const row = [department.name, deptEmployees.length, deptRecords.length, count('SUBMITTED'), count('APPROVED'), count('REJECTED'), sum('', 'actualHours'), deptRecords.reduce((n, r) => n + Number(r.weightedHours || 0) + Number(r.onCallWeightedHours || 0), 0), sum('SUBMITTED', 'totalPayment'), sum('APPROVED', 'totalPayment'), sum('REJECTED', 'totalPayment')];
    sheet.addRow(row);
    totals.employees += row[1]; totals.records += row[2]; totals.pending += row[3]; totals.approved += row[4]; totals.rejected += row[5]; totals.actual += row[6]; totals.weighted += row[7]; totals.pendingPay += row[8]; totals.approvedPay += row[9]; totals.rejectedPay += row[10];
  }
  const totalRow = sheet.addRow(['TOTAL', totals.employees, totals.records, totals.pending, totals.approved, totals.rejected, totals.actual, totals.weighted, totals.pendingPay, totals.approvedPay, totals.rejectedPay]);
  totalRow.font = { bold: true };
  sheet.mergeCells('A1:K1'); sheet.mergeCells('A2:K2');
  sheet.getRow(1).font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
  sheet.getRow(1).height = 30;
  sheet.getRow(2).font = { bold: true, size: 11 };
  const header = sheet.getRow(4); header.font = { bold: true, color: { argb: 'FFFFFFFF' } }; header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF24527A' } }; header.height = 40; header.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  sheet.columns = [{ width: 28 }, { width: 16 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }, { width: 16 }, { width: 22 }, { width: 22 }, { width: 22 }];
  sheet.views = [{ state: 'frozen', ySplit: 4 }];
  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, sheet.rowCount), column: 11 } };
  sheet.eachRow((row, index) => { row.eachCell((cell) => { cell.alignment = { vertical: 'middle', wrapText: true }; cell.border = { bottom: { style: 'thin', color: { argb: 'FFDCE2EA' } } }; }); if (index > 4) for (let c = 7; c <= 11; c += 1) row.getCell(c).numFmt = '#,##0.00'; });
  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function createAllEmployeePaymentXlsx(year, month) {
  const rows = await getAllEmployeePaymentRows(year, month);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('All Employee Payment');
  const headers = ['No', 'Employee Name', 'Department', 'Salary', 'Normal Night', 'Weighted Weekend Day', 'Weighted Weekend Night', 'Weighted Holiday Day', 'Weighted Holiday Night', 'Weighted On-call', 'Hourly Payment', 'Total Payment', 'Total Worked Hours', 'Approval Status'];
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row);
  sheet.columns = [{ width: 7 }, { width: 28 }, { width: 24 }, ...Array(10).fill({ width: 18 }), { width: 18 }];
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
  header.height = 42;
  header.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, rows.length + 1), column: 14 } };
  sheet.eachRow((row, index) => {
    row.eachCell((cell) => { cell.border = { bottom: { style: 'thin', color: { argb: 'FFDCE2EA' } } }; cell.alignment = { vertical: 'middle', wrapText: true }; });
    if (index > 1 && String(row.getCell(2).value) === 'DEPARTMENT TOTAL') row.font = { bold: true };
    if (index > 1) for (let c = 4; c <= 13; c += 1) row.getCell(c).numFmt = '#,##0.00';
    if (index > 1 && row.getCell(2).value !== 'DEPARTMENT TOTAL') { const statusCell = row.getCell(14); statusCell.font = { bold: true, color: { argb: statusCell.value === 'APPROVED' ? 'FF11643D' : statusCell.value === 'REJECTED' ? 'FFA21B13' : 'FF8A4B00' } }; }
  });
  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function findPdfFonts() {
  const serviceDirectory = path.dirname(fileURLToPath(import.meta.url));
  const serverDirectory = path.resolve(serviceDirectory, '..');
  const configuredFont = process.env.PDF_FONT_PATH
    ? (path.isAbsolute(process.env.PDF_FONT_PATH) ? process.env.PDF_FONT_PATH : path.resolve(serverDirectory, process.env.PDF_FONT_PATH))
    : null;
  const firstExisting = (candidates) => candidates.filter(Boolean).find((candidate) => fs.existsSync(candidate)) || null;
  return {
    ethiopic: firstExisting([
      configuredFont,
      path.join(serverDirectory, 'fonts', 'NotoSansEthiopic-Regular.ttf'),
      path.resolve(process.cwd(), 'server', 'fonts', 'NotoSansEthiopic-Regular.ttf'),
      '/usr/share/fonts/truetype/noto/NotoSansEthiopic-Regular.ttf'
    ]),
    latin: firstExisting([
      path.join(serverDirectory, 'fonts', 'DejaVuSans.ttf'),
      path.resolve(process.cwd(), 'server', 'fonts', 'DejaVuSans.ttf'),
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      'C:\\Windows\\Fonts\\DejaVuSans.ttf'
    ]),
    latinBold: firstExisting([
      path.join(serverDirectory, 'fonts', 'DejaVuSans-Bold.ttf'),
      path.resolve(process.cwd(), 'server', 'fonts', 'DejaVuSans-Bold.ttf'),
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
      'C:\\Windows\\Fonts\\DejaVuSans-Bold.ttf'
    ])
  };
}

function drawMixedScriptText(doc, fonts, value, x, top, width, height, options = {}) {
  const text = String(value ?? '');
  const baseSize = options.size || 7;
  const minSize = options.minSize || 4.3;
  const color = options.color || '#111827';
  const align = options.align || 'center';
  const padding = options.padding ?? 4;
  const lines = text.split('\n');
  const maxLineHeight = Math.min(baseSize * 1.3, (height - 2) / Math.max(lines.length, 1));

  const drawLine = (line, lineTop) => {
    const parts = line.match(/[\u1200-\u137F]+|[^\u1200-\u137F]+/g) || [''];
    const getFont = (part) => /[\u1200-\u137F]/.test(part)
      ? fonts.ethiopic
      : (options.bold ? fonts.latinBold : fonts.latin);
    const measure = (fontSize) => parts.map((part) => {
      const font = getFont(part);
      doc.font(font).fontSize(fontSize);
      return { part, font, width: doc.widthOfString(part) };
    });

    const available = Math.max(1, width - (padding * 2));
    let fontSize = baseSize;
    let measured = measure(fontSize);
    let total = measured.reduce((sum, item) => sum + item.width, 0);
    // Numeric values and long Latin names must stay inside their own cells.
    // Shrink only when needed; keep the normal report text comfortably readable.
    while (total > available && fontSize > minSize) {
      fontSize = Math.max(minSize, fontSize - 0.25);
      measured = measure(fontSize);
      total = measured.reduce((sum, item) => sum + item.width, 0);
    }

    let cursor = x + padding;
    if (align === 'center') cursor += Math.max(0, (available - total) / 2);
    else if (align === 'right') cursor += Math.max(0, available - total);
    const lineHeight = Math.min(fontSize * 1.25, maxLineHeight);
    const drawY = lineTop + Math.max(0, (maxLineHeight - lineHeight) / 2);
    doc.save();
    doc.fillColor(color);
    for (const item of measured) {
      doc.font(item.font).fontSize(fontSize);
      doc.text(item.part, cursor, drawY, { lineBreak: false, continued: false });
      cursor += item.width;
    }
    doc.restore();
  };

  const totalHeight = maxLineHeight * lines.length;
  const firstTop = top + Math.max(1, (height - totalHeight) / 2);
  lines.forEach((line, index) => drawLine(line, firstTop + index * maxLineHeight));
}

function pdfPrintValue(value, columnIndex) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '');
  if (columnIndex === 0) return String(Math.round(value));
  // Match the administrator's Excel number format (#,##0.00). This also prevents
  // raw floating-point tails from running over the PDF table borders.
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export async function createDepartmentApprovedPdf(year, month, departmentId) {
  const sections = await getPrintReportSections(year, month, departmentId);
  const chunks = [];
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 18,
    // Pages are added explicitly by startPage(). This prevents PDFKit's
    // implicit first page from ever becoming an unwanted blank/extra page.
    autoFirstPage: false
  });
  const fonts = findPdfFonts();
  if (!fonts.ethiopic || !fonts.latin) {
    throw new AppError('Required PDF fonts are missing. Ensure the Ethiopic and DejaVu Sans font files are included in server/fonts/.', 500);
  }
  fonts.latinBold ||= fonts.latin;
  doc.on('data', (chunk) => chunks.push(chunk));

  const margin = 18;
  const pageWidth = 841.89 - margin * 2; // A4 landscape width in PDF points.
  const pageBottom = 595.28 - margin; // Use the full printable height; no footer/page number is reserved.
  const excelColumnWidths = [5, 22, 11, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 11, 12, 12];
  const widthTotal = excelColumnWidths.reduce((sum, width) => sum + width, 0);
  const columnWidths = excelColumnWidths.map((width) => pageWidth * width / widthTotal);
  const columnX = (column) => margin + columnWidths.slice(0, column).reduce((sum, width) => sum + width, 0);

  const drawCell = (value, column, top, height, options = {}) => {
    const x = columnX(column);
    const width = columnWidths[column];
    const fill = options.fill || '#FFFFFF';
    doc.save();
    doc.fillColor(fill).rect(x, top, width, height).fill();
    doc.lineWidth(options.lineWidth || 0.35).strokeColor(options.border || '#B8C4D2');
    doc.rect(x, top, width, height).stroke();
    doc.restore();
    drawMixedScriptText(doc, fonts, pdfPrintValue(value, column), x, top, width, height, {
      // Use a slightly larger, consistent report font. Font size is never
      // reduced based on the number of employees or the number of pages.
      size: options.size ?? 7,
      minSize: options.minSize ?? 6,
      color: options.color || '#17212F',
      bold: Boolean(options.bold),
      align: options.align || (column === 1 ? 'left' : 'right'),
      padding: column === 1 ? 5 : 2
    });
  };

  const drawTableHeader = (top) => {
    const headerHeight = 40;
    PRINT_HEADERS.forEach((header, column) => {
      drawCell(header.replace(/\s+/g, '\n'), column, top, headerHeight, {
        size: 6.6, minSize: 5.9, bold: true, align: 'center',
        fill: '#DBEAFE', color: '#17365D', border: '#8298B2', lineWidth: 0.45
      });
    });
    return top + headerHeight;
  };

  let pageCount = 0;
  const startPage = (section, firstPage = false) => {
    // Always add exactly the page that will carry content. No implicit empty page.
    doc.addPage({ size: 'A4', layout: 'landscape', margin });
    pageCount += 1;
    let y = margin;
    if (firstPage) {
      drawMixedScriptText(doc, fonts, AMHARIC_TITLE(year), margin, y, pageWidth, 27, {
        size: 13.5, minSize: 11, bold: true, color: '#17365D', align: 'center'
      });
      y += 27;
      drawMixedScriptText(doc, fonts, `Ethiopian ${year}/${month} — ${ETHIOPIAN_MONTHS[Number(month) - 1]}`, margin, y, pageWidth, 18, {
        size: 8.5, minSize: 7.5, color: '#334155', align: 'center'
      });
      y += 21;
    } else {
      drawMixedScriptText(doc, fonts, AMHARIC_TITLE(year), margin, y, pageWidth, 17, {
        size: 9.5, minSize: 8.5, bold: true, color: '#17365D', align: 'center'
      });
      y += 19;
    }
    doc.save().fillColor('#17365D').rect(margin, y, pageWidth, 22).fill().restore();
    drawMixedScriptText(doc, fonts,
      `${AMHARIC_TITLE(year)} — ${section.department.name} — ${ETHIOPIAN_MONTHS[Number(month) - 1]}`,
      margin + 2, y, pageWidth - 4, 22,
      { size: 9.5, minSize: 7.5, bold: true, color: '#FFFFFF', align: 'center' }
    );
    y += 22;
    return drawTableHeader(y);
  };

  const rowHeight = 22;
  const totalRowHeight = 23;
  const signatureHeight = 58;
  const gapBeforeSignatures = 8;
  const spaceForClosing = totalRowHeight + gapBeforeSignatures + signatureHeight;

  for (const section of sections) {
    let y = startPage(section, pageCount === 0);

    for (let index = 0; index < section.employees.length; index += 1) {
      // Keep the department total and signature panel with the final employee
      // whenever they fit. If they do not fit, continue naturally on a new page.
      if (y + rowHeight + spaceForClosing > pageBottom) {
        y = startPage(section, false);
      }
      const row = employeePrintRow(section.employees[index], index);
      row.forEach((value, column) => {
        drawCell(value, column, y, rowHeight, {
          size: 7, minSize: 6,
          align: column === 1 ? 'left' : (column === 0 || column >= 15 ? 'center' : 'right'),
          fill: index % 2 === 0 ? '#FFFFFF' : '#F8FAFC'
        });
      });
      y += rowHeight;
    }

    if (y + spaceForClosing > pageBottom) {
      y = startPage(section, false);
    }

    const totals = departmentTotals(section.employees);
    const totalRow = ['', 'DEPARTMENT TOTAL', '', ...totals.slice(0, 7), totals[7], totals[8], '', totals[9], totals[10], '', ''];
    totalRow.forEach((value, column) => {
      drawCell(value, column, y, totalRowHeight, {
        size: 7, minSize: 6, bold: true,
        align: column === 1 ? 'left' : (column === 0 || column >= 15 ? 'center' : 'right'),
        fill: '#E2E8F0', border: '#8298B2', lineWidth: 0.45
      });
    });
    y += totalRowHeight + gapBeforeSignatures;

    const signatureBlocks = [
      [0, 4, 'ያረጋገጠው ኬዝ ቲም'],
      [4, 8, 'SBFR ቲም'],
      [8, 12, 'ያጸደቀው የፈውስ ህክምና የስራ ሂደት'],
      [12, 17, 'ስራ አስኪያጅ']
    ];
    for (const [start, end, label] of signatureBlocks) {
      const x = columnX(start);
      const width = columnWidths.slice(start, end).reduce((sum, cellWidth) => sum + cellWidth, 0);
      doc.save();
      doc.fillColor('#F8FAFC').rect(x, y, width, signatureHeight).fill();
      doc.lineWidth(0.45).strokeColor('#94A3B8').rect(x, y, width, signatureHeight).stroke();
      doc.restore();
      drawMixedScriptText(doc, fonts, label, x + 2, y + 2, width - 4, 16, {
        size: 6.8, minSize: 5.8, bold: true, color: '#26384C', align: 'center'
      });
      drawMixedScriptText(doc, fonts, 'ስም ____________________', x + 5, y + 20, width - 10, 16, {
        size: 6.1, minSize: 5.2, color: '#26384C', align: 'left'
      });
      drawMixedScriptText(doc, fonts, 'ፊርማ __________________', x + 5, y + 39, width - 10, 16, {
        size: 6.1, minSize: 5.2, color: '#26384C', align: 'left'
      });
    }
  }

  if (pageCount === 0) {
    // Still produce one well-formed page when there are no approved rows.
    doc.addPage({ size: 'A4', layout: 'landscape', margin });
    pageCount = 1;
    drawMixedScriptText(doc, fonts, AMHARIC_TITLE(year), margin, 30, pageWidth, 27, {
      size: 13.5, minSize: 11, bold: true, color: '#17365D', align: 'center'
    });
    drawMixedScriptText(doc, fonts, 'No approved monthly report rows for the selected month.', margin, 90, pageWidth, 24, {
      size: 10, minSize: 8, color: '#334155', align: 'left'
    });
  }

  // Page numbers are intentionally omitted so they cannot create an extra page.

  const finished = new Promise((resolve, reject) => {
    doc.once('end', resolve);
    doc.once('error', reject);
  });
  doc.end();
  await finished;
  return Buffer.concat(chunks);
}
