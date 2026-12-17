const repo = require('../../repositories/properties.repo');
const users = require('../../repositories/users.repo');
const svc = require('../../services/property.service');
const { logAction } = require('../../services/audit.service');
const { paginate, pageParams, serializeProperty, toJsonArray, toBool } = require('../../utils/helpers');

const filtersOf = (q) => ({ q: q.q, type: q.type, city: q.city, approval: q.approval, dealer: q.dealer, status: q.status, active: q.active, featured: q.featured });
const out = async (id) => serializeProperty(await repo.findById(id));

async function list(req, res, next) {
  try {
    const { page, limit, offset } = pageParams(req.query, { defaultLimit: 20 });
    const { rows, total } = await repo.listAdmin(filtersOf(req.query), { sort: req.query.sort, dir: req.query.dir, limit, offset });
    res.json({ success: true, data: paginate({ rows: rows.map(serializeProperty), total, page, perPage: limit }) });
  } catch (err) { next(err); }
}

async function load(req, res) {
  const row = await repo.findById(parseInt(req.params.id, 10));
  if (!row) res.status(404).json({ success: false, message: 'Property not found' });
  return row;
}

async function getOne(req, res, next) {
  try { const r = await load(req, res); if (r) res.json({ success: true, data: serializeProperty(r) }); } catch (e) { next(e); }
}

async function create(req, res, next) {
  try {
    const body = req.body || {};
    const errors = svc.validate(body, { requireTitle: true });
    if (!body.dealer_firebase_uid) errors.dealer_firebase_uid = ['Select the dealer who owns this listing.'];
    const media = svc.filterMedia(toJsonArray(body.image_urls) || [], body.video_url);
    if (!media.images.length) errors.images = ['At least one image is required.'];
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });

    const dealer = await users.findByFirebaseUid(body.dealer_firebase_uid);
    const id = await svc.create({
      dealerUid: body.dealer_firebase_uid, dealerName: body.dealer_name || (dealer && dealer.name), body,
      images: media.images, video: media.video, approval: 'approved',
    });
    await logAction(req, 'create_property', 'property', id, { title: body.title });
    res.status(201).json({ success: true, data: await out(id) });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const row = await load(req, res); if (!row) return;
    const body = req.body || {};
    const errors = svc.validate(body, { requireTitle: false });
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });
    await svc.update(row.id, body, svc.ADMIN_UPDATABLE);
    if (Array.isArray(body.image_urls)) {
      const media = svc.filterMedia(body.image_urls, body.video_url ?? row.video);
      if (media.images.length) await repo.update(row.id, { images: JSON.stringify(media.images), video: media.video });
    }
    await logAction(req, 'update_property', 'property', row.id, Object.keys(body));
    res.json({ success: true, data: await out(row.id) });
  } catch (err) { next(err); }
}

const setApproval = (approval) => async (req, res, next) => {
  try {
    const row = await load(req, res); if (!row) return;
    const reason = approval === 'rejected' ? String((req.body && req.body.reason) || '').slice(0, 300) || null : null;
    await repo.update(row.id, { approval, rejection_reason: reason });
    await logAction(req, `${approval}_property`, 'property', row.id, { reason });
    res.json({ success: true, data: await out(row.id) });
  } catch (err) { next(err); }
};

const setFlag = (col, action) => async (req, res, next) => {
  try {
    const row = await load(req, res); if (!row) return;
    const value = req.body && req.body.value !== undefined ? (toBool(req.body.value) ? 1 : 0) : (row[col] ? 0 : 1);
    await repo.update(row.id, { [col]: value });
    await logAction(req, action, 'property', row.id, { value });
    res.json({ success: true, data: await out(row.id) });
  } catch (err) { next(err); }
};

async function remove(req, res, next) {
  try {
    const row = await load(req, res); if (!row) return;
    await repo.remove(row.id);
    await logAction(req, 'delete_property', 'property', row.id, { title: row.title });
    res.json({ success: true });
  } catch (err) { next(err); }
}

module.exports = {
  list, getOne, create, update, remove, filtersOf,
  approve: setApproval('approved'), reject: setApproval('rejected'),
  toggleFeatured: setFlag('is_featured', 'toggle_featured'), toggleActive: setFlag('is_active', 'toggle_active'),
};
