const AuditLog = require('../models/AuditLog');

async function logAudit({ actorId, actorRole, action, targetCollection, targetId, summary, metadata = {}, ipAddress = '' }) {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      action,
      targetCollection,
      targetId: String(targetId),
      summary,
      metadata,
      ipAddress,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit };
