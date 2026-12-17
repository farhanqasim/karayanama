/**
 * lib/helpers.js – small shared utilities.
 */

function toBool(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  return ['1', 'true', 'yes', 'y', 'on'].includes(String(v).toLowerCase().trim());
}

function toNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = parseFloat(String(v).replace(/[, ]/g, ''));
  return Number.isNaN(n) ? null : n;
}

function toInt(v) {
  const n = toNumber(v);
  return n === null ? null : Math.trunc(n);
}

/** Accepts an array or a JSON-encoded array string, otherwise null. */
function toJsonArray(v) {
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed;
    } catch (_) { /* ignore */ }
  }
  return null;
}

/** Laravel-compatible paginator shape (the Flutter app depends on it). */
function paginate({ rows, total, page, perPage }) {
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  return {
    current_page: page,
    data: rows,
    from: total === 0 ? null : (page - 1) * perPage + 1,
    last_page: lastPage,
    per_page: perPage,
    to: total === 0 ? null : Math.min(page * perPage, total),
    total,
  };
}

/** Parse ?page & ?limit with sane bounds. */
function pageParams(query, { defaultLimit = 10, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

/** Escape % and _ so user input cannot act as LIKE wildcards. */
function likeTerm(s) {
  return `%${String(s).trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

/** Build "ORDER BY" from a whitelist; never interpolates user input. */
function orderBy(sortKey, dirKey, allowed, fallback) {
  const col = allowed[sortKey] || fallback;
  const dir = String(dirKey).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `${col} ${dir}`;
}

const JSON_FIELDS = [
  'amenities_main', 'amenities_rooms', 'amenities_community',
  'amenities_healthcare', 'amenities_business', 'images',
];
const BOOL_FIELDS = ['negotiable', 'is_private', 'is_active', 'is_featured'];

/** DB row → API shape (JSON columns parsed, 0/1 → boolean). */
function serializeProperty(row) {
  if (!row) return null;
  const out = { ...row };
  for (const f of JSON_FIELDS) {
    if (typeof out[f] === 'string') {
      try { out[f] = JSON.parse(out[f]); } catch (_) { out[f] = null; }
    }
  }
  for (const f of BOOL_FIELDS) {
    if (f in out) out[f] = Boolean(out[f]);
  }
  return out;
}

function safeJson(v) {
  try { return JSON.stringify(v); } catch (_) { return null; }
}

module.exports = {
  toBool, toNumber, toInt, toJsonArray, paginate, pageParams,
  likeTerm, orderBy, serializeProperty, safeJson,
};
