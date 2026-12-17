/**
 * Authenticated dealer routes.
 *   POST   /api/properties            multipart OR JSON with image_urls/video_url
 *   GET    /api/dealer/properties
 *   PATCH  /api/dealer/properties/:id
 *   DELETE /api/dealer/properties/:id
 *   POST   /api/uploads/signature     direct-to-storage upload parameters
 */
const repo = require('../../repositories/properties.repo');
const media = require('../../providers/media');
const settings = require('../../services/settings.service');
const svc = require('../../services/property.service');
const { paginate, serializeProperty, toJsonArray } = require('../../utils/helpers');

const IMAGE_FIELD = /^images(\[\d*\])?$/; // the app sends images, images[] or images[0]
const PER_PAGE = 10;

async function index(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const { rows, total } = await repo.listByDealer(req.firebaseUid, req.query, PER_PAGE, (page - 1) * PER_PAGE);
    res.json({ success: true, data: paginate({ rows: rows.map(serializeProperty), total, page, perPage: PER_PAGE }) });
  } catch (err) { next(err); }
}

async function store(req, res, next) {
  try {
    const body = req.body || {};
    const errors = svc.validate(body, { requireTitle: true });
    const maxImages = parseInt(await settings.get('max_images_per_property', '20'), 10) || 20;

    let images = [];
    let video = null;
    const files = req.files || [];
    const imageFiles = files.filter((f) => IMAGE_FIELD.test(f.fieldname) && /^image\//.test(f.mimetype));
    const videoFile = files.find((f) => f.fieldname === 'video' && /^video\//.test(f.mimetype));

    if (imageFiles.length || videoFile) {
      if (imageFiles.length > maxImages) errors.images = [`You may upload at most ${maxImages} images.`];
      if (!Object.keys(errors).length) {
        images = await Promise.all(imageFiles.map((f) => media.uploadBuffer(f.buffer, 'image')));
        if (videoFile) video = await media.uploadBuffer(videoFile.buffer, 'video');
      }
    } else {
      ({ images, video } = svc.filterMedia(toJsonArray(body.image_urls) || [], body.video_url));
      if (images.length > maxImages) errors.images = [`You may upload at most ${maxImages} images.`];
    }
    if (!errors.images && images.length === 0 && !Object.keys(errors).length) errors.images = ['At least one image is required.'];
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });

    const needsApproval = await settings.getBool('require_property_approval');
    const id = await svc.create({
      dealerUid: req.firebaseUid, dealerName: body.dealer_name || req.user.name, body, images, video,
      approval: needsApproval ? 'pending' : 'approved',
    });
    res.status(201).json({ success: true, data: serializeProperty(await repo.findById(id)) });
  } catch (err) { next(err); }
}

async function loadOwned(req, res) {
  const id = parseInt(req.params.id, 10);
  const property = Number.isInteger(id) ? await repo.findById(id) : null;
  if (!property) { res.status(404).json({ success: false, message: 'Not found' }); return null; }
  if (property.dealer_firebase_uid !== req.firebaseUid) { res.status(403).json({ success: false, message: 'Forbidden' }); return null; }
  return property;
}

async function update(req, res, next) {
  try {
    const property = await loadOwned(req, res);
    if (!property) return;
    const body = req.body || {};
    const errors = svc.validate(Object.fromEntries(Object.entries(body).filter(([k]) => svc.DEALER_UPDATABLE.includes(k))), { requireTitle: false });
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });
    await svc.update(property.id, body, svc.DEALER_UPDATABLE);
    res.json({ success: true, data: serializeProperty(await repo.findById(property.id)) });
  } catch (err) { next(err); }
}

async function destroy(req, res, next) {
  try {
    const property = await loadOwned(req, res);
    if (!property) return;
    await repo.remove(property.id);
    res.json({ success: true });
  } catch (err) { next(err); }
}

function signature(req, res) {
  try {
    res.json({ success: true, data: media.createUploadSignature(req.body && req.body.resource_type) });
  } catch (err) {
    console.error('signature error:', err.message);
    res.status(503).json({ success: false, message: 'Media uploads are not configured' });
  }
}

module.exports = { index, store, update, destroy, signature };
