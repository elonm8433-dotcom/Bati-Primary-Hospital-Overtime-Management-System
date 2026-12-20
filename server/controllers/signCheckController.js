import { asyncHandler } from '../utils/asyncHandler.js';
import { getSignCheckContext, saveSignCheck, sendCorrectionNotification, resolveNotification } from '../services/signCheckService.js';

export const context = asyncHandler(async (req, res) => {
  const data = await getSignCheckContext(req.user, req.query.year, req.query.month, req.query.departmentId, req.query.employeeId);
  res.json({ success: true, data });
});

export const compare = asyncHandler(async (req, res) => {
  const data = await saveSignCheck(req.user, req.body);
  res.json({ success: true, data });
});

export const sendNotification = asyncHandler(async (req, res) => {
  const data = await sendCorrectionNotification(req.user, req.body);
  res.json({ success: true, data });
});

export const resolve = asyncHandler(async (req, res) => {
  const data = await resolveNotification(req.user, req.params.recordId);
  res.json({ success: true, data });
});
