const { z } = require('zod');
const firebase = require('../../providers/firebase');
const users = require('../../repositories/users.repo');
const properties = require('../../repositories/properties.repo');
const { logAction } = require('../../services/audit.service');
const { paginate, pageParams } = require('../../utils/helpers');
const { validate } = require('../../utils/validate');

const filtersOf = (q) => ({ q: q.q, role: q.role, status: q.status });

async function list(req, res, next) {
  try {
    const { page, limit, offset } = pageParams(req.query, { defaultLimit: 20 });
    const { rows, total } = await users.search({ filters: filtersOf(req.query), sort: req.query.sort, dir: req.query.dir, limit, offset });
    res.json({ success: true, data: paginate({ rows, total, page, perPage: limit }) });
  } catch (err) { next(err); }
}

async function getOne(req, res, next) {
  try {
    const user = await users.findDetail(parseInt(req.params.id, 10));
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: { ...user, properties: await properties.recentByDealer(user.firebase_uid) } });
  } catch (err) { next(err); }
}

const updateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['tenant', 'dealer']).nullable().optional(),
});
async function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const d = validate(updateSchema, req.body);
    if (!(await users.findById(id))) return res.status(404).json({ success: false, message: 'User not found' });
    await users.updateFields(id, d);
    await logAction(req, 'update_user', 'user', id, d);
    res.json({ success: true, data: await users.findDetail(id) });
  } catch (err) { next(err); }
}

const setBlocked = (blocked) => async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const user = await users.findById(id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const reason = blocked ? String((req.body && req.body.reason) || '').slice(0, 300) || null : null;
    await users.setBlocked(id, blocked, reason);
    let fb = 'skipped';
    try {
      if (user.firebase_uid) { await firebase.getAuth().updateUser(user.firebase_uid, { disabled: blocked }); fb = 'updated'; }
    } catch (e) { fb = `failed: ${e.code || e.message}`; }
    await logAction(req, blocked ? 'block_user' : 'unblock_user', 'user', id, { reason, firebase: fb });
    res.json({ success: true, data: await users.findDetail(id), firebase: fb });
  } catch (err) { next(err); }
};

async function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const user = await users.findById(id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const yes = (v) => ['1', 'true'].includes(String(v));
    let removedProps = 0;
    if (yes(req.query.delete_properties) && user.firebase_uid) removedProps = (await properties.removeByDealer(user.firebase_uid)).changes;
    await users.remove(id);
    let fb = 'kept';
    if (yes(req.query.delete_firebase) && user.firebase_uid) {
      try { await firebase.getAuth().deleteUser(user.firebase_uid); fb = 'deleted'; } catch (e) { fb = `failed: ${e.code || e.message}`; }
    }
    await logAction(req, 'delete_user', 'user', id, { email: user.email, removedProps, firebase: fb });
    res.json({ success: true, removed_properties: removedProps, firebase: fb });
  } catch (err) { next(err); }
}

/** Import users that exist in Firebase Auth but not yet in the database. */
async function syncFirebase(req, res, next) {
  try {
    let created = 0, scanned = 0, pageToken;
    do {
      const r = await firebase.getAuth().listUsers(1000, pageToken);
      for (const u of r.users) {
        scanned++;
        const ins = await users.importFromFirebase({ uid: u.uid, name: u.displayName || 'User', email: (u.email || `${u.uid}@firebase.local`).toLowerCase(), phone: u.phoneNumber, disabled: u.disabled });
        created += ins.changes;
      }
      pageToken = r.pageToken;
    } while (pageToken);
    await logAction(req, 'sync_firebase_users', 'user', null, { scanned, created });
    res.json({ success: true, scanned, created });
  } catch (err) { next(err); }
}

module.exports = { list, getOne, update, remove, syncFirebase, filtersOf, block: setBlocked(true), unblock: setBlocked(false) };
