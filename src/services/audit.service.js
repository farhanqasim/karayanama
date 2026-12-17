/** Writes admin activity to the audit log. Never throws. */
const repo = require('../repositories/audit.repo');
const { safeJson } = require('../utils/helpers');

async function logAction(req, action, entity = null, entityId = null, details = null) {
  try {
    const admin = req.admin || {};
    await repo.insert({
      adminId: admin.id ?? null,
      adminEmail: admin.email ?? (details && details.email) ?? null,
      action,
      entity,
      entityId: entityId === null || entityId === undefined ? null : String(entityId),
      details: details ? safeJson(details) : null,
      ip: req.ip || null,
    });
  } catch (err) {
    console.error('audit log failed:', err.message);
  }
}

module.exports = { logAction };
