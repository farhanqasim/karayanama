/** Admin accounts: login with lock-out, JWT tokens, password changes. */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const repo = require('../repositories/admins.repo');
const { ROLE_PERMISSIONS } = require('../utils/permissions');

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

function secret() {
  if (!config.admin.jwtSecret || config.admin.jwtSecret.length < 32) throw new Error('ADMIN_JWT_SECRET must be set (min 32 chars)');
  return config.admin.jwtSecret;
}

const signToken = (admin) =>
  jwt.sign({ sub: admin.id, v: admin.token_version, role: admin.role }, secret(), { algorithm: 'HS256', expiresIn: config.admin.jwtExpiresIn });

const verifyToken = (token) => jwt.verify(token, secret(), { algorithms: ['HS256'] });

const publicAdmin = (a) => ({
  id: a.id, email: a.email, name: a.name, role: a.role, is_active: Boolean(a.is_active), last_login_at: a.last_login_at, created_at: a.created_at,
});
const permissionsFor = (role) => ROLE_PERMISSIONS[role] || [];

/** Returns { ok:true, admin } or { ok:false, reason:'invalid'|'locked', admin? } */
async function authenticate(email, password) {
  const admin = await repo.findByEmail(String(email).trim().toLowerCase());
  if (!admin || !admin.is_active) {
    await bcrypt.compare(password, DUMMY_HASH); // equalise timing
    return { ok: false, reason: 'invalid', admin };
  }
  if (admin.locked_until && Date.parse(admin.locked_until) > Date.now()) return { ok: false, reason: 'locked', admin };
  if (!(await bcrypt.compare(password, admin.password_hash))) {
    const attempts = admin.failed_attempts + 1;
    const lock = attempts >= config.admin.maxFailedLogins ? new Date(Date.now() + config.admin.lockMinutes * 60000).toISOString() : null;
    await repo.recordFailedLogin(admin.id, lock ? 0 : attempts, lock);
    return { ok: false, reason: 'invalid', admin };
  }
  await repo.recordLogin(admin.id);
  return { ok: true, admin };
}

const hashPassword = (pw) => bcrypt.hash(pw, 12);
const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

module.exports = { signToken, verifyToken, publicAdmin, permissionsFor, authenticate, hashPassword, checkPassword };
