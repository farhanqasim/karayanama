const { z } = require('zod');
const admins = require('../../repositories/admins.repo');
const auth = require('../../services/adminAuth.service');
const { logAction } = require('../../services/audit.service');
const { ROLES } = require('../../utils/permissions');
const { passwordRule } = require('./auth.controller');
const { validate } = require('../../utils/validate');

const createSchema = z.object({ email: z.string().email().max(200), name: z.string().trim().min(2).max(100), password: passwordRule, role: z.enum(ROLES) });
const patchSchema = z.object({ name: z.string().trim().min(2).max(100).optional(), role: z.enum(ROLES).optional(), is_active: z.boolean().optional(), password: passwordRule.optional() });

async function list(_req, res, next) {
  try { res.json({ success: true, data: (await admins.listAll()).map(auth.publicAdmin) }); } catch (e) { next(e); }
}

async function create(req, res, next) {
  try {
    const d = validate(createSchema, req.body);
    const email = d.email.toLowerCase();
    if (await admins.findByEmail(email)) {
      return res.status(422).json({ success: false, message: 'Validation error', errors: { email: ['This email is already an admin'] } });
    }
    const id = await admins.create({ email, name: d.name, passwordHash: await auth.hashPassword(d.password), role: d.role });
    await logAction(req, 'create_admin', 'admin', id, { email, role: d.role });
    res.status(201).json({ success: true, data: auth.publicAdmin(await admins.findById(id)) });
  } catch (e) { next(e); }
}

async function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const target = await admins.findById(id);
    if (!target) return res.status(404).json({ success: false, message: 'Admin not found' });
    const d = validate(patchSchema, req.body);
    const losesSuper = target.role === 'super_admin' && ((d.role && d.role !== 'super_admin') || d.is_active === false);
    if (losesSuper && (await admins.activeSuperAdminsExcept(id)) === 0) {
      return res.status(422).json({ success: false, message: 'At least one active super admin is required' });
    }
    const fields = {};
    if (d.name) fields.name = d.name;
    if (d.role) fields.role = d.role;
    if (d.is_active !== undefined) fields.is_active = d.is_active ? 1 : 0;
    if (d.password) fields.password_hash = await auth.hashPassword(d.password);
    await admins.update(id, fields, Object.keys(fields).length > 0); // changes sign the admin out everywhere
    await logAction(req, 'update_admin', 'admin', id, { ...d, password: d.password ? '***' : undefined });
    res.json({ success: true, data: auth.publicAdmin(await admins.findById(id)) });
  } catch (e) { next(e); }
}

async function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const target = await admins.findById(id);
    if (!target) return res.status(404).json({ success: false, message: 'Admin not found' });
    if (id === req.admin.id) return res.status(422).json({ success: false, message: 'You cannot delete your own account' });
    if (target.role === 'super_admin' && (await admins.activeSuperAdminsExcept(id)) === 0) {
      return res.status(422).json({ success: false, message: 'At least one active super admin is required' });
    }
    await admins.remove(id);
    await logAction(req, 'delete_admin', 'admin', id, { email: target.email });
    res.json({ success: true });
  } catch (e) { next(e); }
}

module.exports = { list, create, update, remove };
