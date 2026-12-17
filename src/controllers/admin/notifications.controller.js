const { z } = require('zod');
const users = require('../../repositories/users.repo');
const broadcasts = require('../../repositories/broadcasts.repo');
const push = require('../../providers/push');
const { logAction } = require('../../services/audit.service');
const { paginate, pageParams } = require('../../utils/helpers');
const { validate } = require('../../utils/validate');

const schema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(500),
  audience: z.enum(['all', 'tenant', 'dealer', 'user']).default('all'),
  user_id: z.number().int().positive().optional(),
});

async function send(req, res, next) {
  try {
    const d = validate(schema, req.body);
    if (d.audience === 'user' && !d.user_id) throw Object.assign(new Error('Validation error'), { status: 422, errors: { user_id: ['Choose a user'] } });

    const tokens = [...new Set((await users.fcmTokens({ audience: d.audience, userId: d.user_id })).map((r) => r.fcm_token))];
    if (!tokens.length) return res.status(422).json({ success: false, message: 'No registered devices for this audience' });

    const { sent, failed, deadTokens } = await push.sendToMany(tokens, { title: d.title, body: d.body, data: { type: 'broadcast' } });
    for (const t of deadTokens) await users.clearFcmToken(t);

    const id = await broadcasts.insert({ title: d.title, body: d.body, audience: d.audience, target: tokens.length, sent, failed, adminId: req.admin.id, adminEmail: req.admin.email });
    await logAction(req, 'send_notification', 'broadcast', id, { audience: d.audience, sent, failed });
    res.json({ success: true, data: { id, target: tokens.length, sent, failed } });
  } catch (err) { next(err); }
}

async function list(req, res, next) {
  try {
    const { page, limit, offset } = pageParams(req.query, { defaultLimit: 20 });
    const { rows, total } = await broadcasts.list(limit, offset);
    res.json({ success: true, data: paginate({ rows, total, page, perPage: limit }) });
  } catch (err) { next(err); }
}

module.exports = { send, list };
