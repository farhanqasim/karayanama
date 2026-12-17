const stats = require('../../repositories/stats.repo');
const broadcasts = require('../../repositories/broadcasts.repo');
const users = require('../../repositories/users.repo');
const properties = require('../../repositories/properties.repo');
const usersCtl = require('./users.controller');
const propsCtl = require('./properties.controller');

async function dashboard(_req, res, next) {
  try {
    const [data, count] = await Promise.all([stats.dashboard(), broadcasts.count()]);
    res.json({ success: true, data: { ...data, broadcasts: count } });
  } catch (err) { next(err); }
}

/** Time series for charts. ?days=30 */
async function analytics(req, res, next) {
  try {
    const days = Math.min(365, Math.max(7, parseInt(req.query.days, 10) || 30));
    const r = await stats.signupsAndListings(days);
    const fill = (rows) => {
      const map = Object.fromEntries(rows.map((x) => [String(x.d).slice(0, 10), x.c]));
      const out = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        out.push({ date: d, count: map[d] || 0 });
      }
      return out;
    };
    res.json({ success: true, data: { days, signups: fill(r.users), listings: fill(r.properties), properties_by_approval: r.byApproval } });
  } catch (err) { next(err); }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
async function propertyReport(req, res, next) {
  try {
    const { column, rows } = await stats.propertyReport({
      group: req.query.group, from: DATE.test(req.query.from || '') ? req.query.from : null, to: DATE.test(req.query.to || '') ? req.query.to : null,
    });
    res.json({ success: true, data: { group: Object.keys(stats.GROUP_COLUMNS).find((k) => stats.GROUP_COLUMNS[k] === column), rows } });
  } catch (err) { next(err); }
}

function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function exportCsv(req, res, next) {
  try {
    let rows, header;
    if (req.params.kind === 'users') {
      rows = await users.exportRows(usersCtl.filtersOf(req.query));
      header = ['id', 'name', 'email', 'phone', 'role', 'status', 'property_count', 'last_seen_at', 'created_at'];
    } else if (req.params.kind === 'properties') {
      rows = await properties.exportRows(propsCtl.filtersOf(req.query));
      header = ['id', 'title', 'property_type', 'amount_type', 'status', 'city', 'area', 'price', 'bedrooms', 'bathrooms', 'dealer_name', 'approval', 'is_active', 'is_featured', 'created_at'];
    } else return res.status(404).json({ success: false, message: 'Unknown export' });
    const csv = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('\uFEFF' + csv);
  } catch (err) { next(err); }
}

module.exports = { dashboard, analytics, propertyReport, exportCsv };
