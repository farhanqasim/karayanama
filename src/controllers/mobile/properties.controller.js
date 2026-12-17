/** Public routes used by the mobile app: list + details of live listings. */
const repo = require('../../repositories/properties.repo');
const { paginate, serializeProperty } = require('../../utils/helpers');

const PER_PAGE = 10;

async function index(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const { rows, total } = await repo.listPublic({
      type: req.query.type, city: req.query.city, minPrice: req.query.min_price, maxPrice: req.query.max_price,
      bedrooms: req.query.bedrooms, sort: req.query.sort, q: req.query.q, limit: PER_PAGE, offset: (page - 1) * PER_PAGE,
    });
    res.json({ success: true, data: paginate({ rows: rows.map(serializeProperty), total, page, perPage: PER_PAGE }) });
  } catch (err) { next(err); }
}

async function show(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const row = Number.isInteger(id) ? await repo.findPublicById(id) : null;
    if (!row) return res.status(404).json({ success: false, message: 'Property not found' });
    res.json({ success: true, data: serializeProperty(row) });
  } catch (err) { next(err); }
}

module.exports = { index, show };
