import { AuditLog } from '../models/index.js';

export async function audit(user, action, entity, entityId = '', details = {}) {
  try {
    await AuditLog.create({
      actor: user?._id || null,
      actorUsername: user?.username || 'SYSTEM',
      action, entity, entityId: String(entityId || ''), details
    });
  } catch (error) {
    console.error('Audit log write failed:', error.message);
    throw error;
  }
}
