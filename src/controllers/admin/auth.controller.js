const { z } = require('zod');
const admins = require('../../repositories/admins.repo');
const auth = require('../../services/adminAuth.service');
const { logAction } = require('../../services/audit.service');
const { validate } = require('../../utils/validate');

const loginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });
const passwordRule = z.string().min(10, 'Password must be at least 10 characters').max(200)
  .regex(/[A-Za-z]/, 'Password needs a letter').regex(/[0-9]/, 'Password needs a number');

async function login(req, res, next) {
  try {
    const { email, password } = validate(loginSchema, req.body);
    const result = await auth.authenticate(email, password);
    if (!result.ok) {
      await logAction(req, 'login_failed', 'admin', result.admin ? result.admin.id : null, { email });
      const msg = result.reason === 'locked' ? 'Account temporarily locked. Try again later.' : 'Invalid email or password';
      return res.status(401).json({ success: false, message: msg });
    }
    req.admin = result.admin;
    await logAction(req, 'login', 'admin', result.admin.id);
    res.json({ success: true, data: { token: auth.signToken(result.admin), admin: auth.publicAdmin(result.admin), permissions: auth.permissionsFor(result.admin.role) } });
  } catch (err) { next(err); }
}

const me = (req, res) => res.json({ success: true, data: { admin: auth.publicAdmin(req.admin), permissions: req.permissions } });

async function logout(req, res, next) {
  try {
    await admins.bumpTokenVersion(req.admin.id);
    await logAction(req, 'logout', 'admin', req.admin.id);
    res.json({ success: true });
  } catch (err) { next(err); }
}

const profileSchema = z.object({ name: z.string().trim().min(2).max(100) });
async function updateProfile(req, res, next) {
  try {
    const { name } = validate(profileSchema, req.body);
    await admins.update(req.admin.id, { name });
    await logAction(req, 'update_profile', 'admin', req.admin.id);
    res.json({ success: true, data: auth.publicAdmin(await admins.findById(req.admin.id)) });
  } catch (err) { next(err); }
}

const pwSchema = z.object({ current_password: z.string().min(1), new_password: passwordRule });
async function changePassword(req, res, next) {
  try {
    const { current_password, new_password } = validate(pwSchema, req.body);
    if (!(await auth.checkPassword(current_password, req.admin.password_hash))) {
      return res.status(422).json({ success: false, message: 'Validation error', errors: { current_password: ['Current password is incorrect'] } });
    }
    await admins.update(req.admin.id, { password_hash: await auth.hashPassword(new_password) }, true);
    await logAction(req, 'change_password', 'admin', req.admin.id);
    res.json({ success: true, data: { token: auth.signToken(await admins.findById(req.admin.id)) } });
  } catch (err) { next(err); }
}

module.exports = { login, me, logout, updateProfile, changePassword, passwordRule };
