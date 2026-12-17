/** GET/PUT /api/users/me – lets the app record role, name and phone. */
const users = require('../../repositories/users.repo');

const ROLES = ['tenant', 'dealer'];
const publicUser = (u) => ({ id: u.id, firebase_uid: u.firebase_uid, name: u.name, email: u.email, phone: u.phone, role: u.role, status: u.status });

const me = (req, res) => res.json({ success: true, data: publicUser(req.user) });

async function updateMe(req, res, next) {
  try {
    const { role, name, phone } = req.body || {};
    const errors = {};
    if (role !== undefined && !ROLES.includes(role)) errors.role = ['The role must be tenant or dealer.'];
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 100)) errors.name = ['Invalid name.'];
    if (phone !== undefined && (typeof phone !== 'string' || phone.length > 30)) errors.phone = ['Invalid phone.'];
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });

    await users.updateOwnProfile(req.user.id, { role, name: name ? name.trim() : undefined, phone });
    res.json({ success: true, data: publicUser(await users.findById(req.user.id)) });
  } catch (err) { next(err); }
}

module.exports = { me, updateMe };
