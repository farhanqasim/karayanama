const audit = require('../../repositories/audit.repo');
const { paginate, pageParams } = require('../../utils/helpers');

async function list(req, res, next) {
  try {
    const { page, limit, offset } = pageParams(req.query, { defaultLimit: 30 });
    const { rows, total } = await audit.list({ action: req.query.action, entity: req.query.entity, q: req.query.q }, limit, offset);
    res.json({ success: true, data: paginate({ rows, total, page, perPage: limit }) });
  } catch (e) { next(e); }
}

module.exports = { list };
