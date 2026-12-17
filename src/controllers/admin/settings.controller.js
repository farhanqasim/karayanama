const { z } = require('zod');
const settings = require('../../services/settings.service');
const { logAction } = require('../../services/audit.service');
const { validate } = require('../../utils/validate');

const bool = z.enum(['true', 'false']);
/** To add a setting: add it here, to DEFAULT_SETTINGS in src/db/schema.js, and use settings.get('name'). */
const schema = z.object({
  app_name: z.string().trim().min(1).max(60),
  support_email: z.union([z.literal(''), z.string().email().max(200)]),
  support_phone: z.string().trim().max(30),
  require_property_approval: bool,
  maintenance_mode: bool,
  max_images_per_property: z.string().regex(/^\d+$/).refine((v) => +v >= 1 && +v <= 20, 'Must be 1–20'),
}).partial().strict();

async function get(_req, res, next) {
  try { res.json({ success: true, data: await settings.getAll(true) }); } catch (e) { next(e); }
}

async function update(req, res, next) {
  try {
    const body = {};
    for (const [k, v] of Object.entries(req.body || {})) body[k] = typeof v === 'boolean' || typeof v === 'number' ? String(v) : v;
    const d = validate(schema, body);
    for (const [k, v] of Object.entries(d)) await settings.set(k, v);
    await logAction(req, 'update_settings', 'settings', null, d);
    res.json({ success: true, data: await settings.getAll(true) });
  } catch (e) { next(e); }
}

module.exports = { get, update };
