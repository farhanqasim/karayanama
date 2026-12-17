/** Admin JWT authentication + role-based permission checks. */
const admins = require('../repositories/admins.repo');
const auth = require('../services/adminAuth.service');
const { can } = require('../utils/permissions');

async function adminAuth(req, res, next) {
  try {
    const m = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
    if (!m) return res.status(401).json({ success: false, message: 'Authentication required' });

    let payload;
    try { payload = auth.verifyToken(m[1].trim()); }
    catch (_) { return res.status(401).json({ success: false, message: 'Session expired, please sign in again' }); }

    const admin = await admins.findById(payload.sub);
    if (!admin || !admin.is_active || admin.token_version !== payload.v) {
      return res.status(401).json({ success: false, message: 'Session is no longer valid' });
    }
    req.admin = admin;
    req.permissions = auth.permissionsFor(admin.role);
    next();
  } catch (err) { next(err); }
}

const requirePermission = (perm) => (req, res, next) =>
  can(req.admin.role, perm) ? next() : res.status(403).json({ success: false, message: 'You do not have permission to do this' });

module.exports = { adminAuth, requirePermission };
