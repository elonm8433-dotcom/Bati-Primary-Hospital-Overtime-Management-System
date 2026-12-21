export function buildExcelImportMessage(data, { admin = false } = {}) {
  const imported = Number(data?.acceptedCount ?? data?.imported ?? 0);
  const rejectedCount = Number(data?.rejectedCount ?? 0);
  const rejectedRows = Array.isArray(data?.rejected) ? data.rejected : [];
  const savedAs = admin ? 'APPROVED' : 'PENDING';
  const verb = admin ? 'saved' : 'submitted';
  const lines = [];

  if (data?.allApproved || (imported === 0 && rejectedCount > 0)) {
    lines.push(`No employee rows were uploaded. All ${rejectedCount} employee row(s) were already APPROVED, so every row was skipped.`);
  } else {
    lines.push(`${imported} eligible employee row(s) were ${verb} successfully as ${savedAs}.`);
    if (rejectedCount > 0) {
      lines.push(`${rejectedCount} already-approved employee row(s) were rejected and not uploaded. Other eligible rows, including pending rows and rows with no previous data, were accepted.`);
    } else {
      lines.push('No already-approved employee rows were found.');
    }
  }

  if (admin && Number.isFinite(Number(data?.totalHours)) && Number.isFinite(Number(data?.departmentLimit))) {
    lines.push(`${Number(data.totalHours).toLocaleString(undefined, { maximumFractionDigits: 2 })} / ${Number(data.departmentLimit).toLocaleString(undefined, { maximumFractionDigits: 2 })} actual hours.`);
  }

  if (rejectedRows.length) {
    lines.push(data?.allApproved || imported === 0 ? 'Rows already approved:' : 'Rejected rows:');
    lines.push(...rejectedRows);
  }

  return lines.join('\n');
}
