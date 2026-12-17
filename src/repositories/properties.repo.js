/** All SQL for the `properties` table. */
const db = require('../db');
const { likeTerm, orderBy, toBool } = require('../utils/helpers');

const PUBLIC_ORDER = {
  oldest: 'is_featured DESC, created_at ASC',
  price_asc: 'is_featured DESC, price ASC',
  price_desc: 'is_featured DESC, price DESC',
  newest: 'is_featured DESC, created_at DESC',
};
const ADMIN_SORTS = { created: 'p.created_at', price: 'p.price', title: 'p.title', city: 'p.city' };

/** Columns that may be written. Keys never come from user input. */
const COLUMNS = [
  'dealer_firebase_uid', 'dealer_name', 'title', 'description', 'property_type', 'amount_type', 'negotiable',
  'status', 'city', 'area', 'address', 'size', 'size_unit', 'price', 'bedrooms', 'bathrooms', 'requirements',
  'is_private', 'amenities_main', 'amenities_rooms', 'amenities_community', 'amenities_healthcare',
  'amenities_business', 'images', 'video', 'approval', 'rejection_reason', 'is_active', 'is_featured',
];

const esc = () => db.dialect.likeEscape;

async function page(clause, params, order, limit, offset, alias = '') {
  const { cnt } = await db.get(`SELECT COUNT(*) AS cnt FROM properties ${alias} ${clause}`, params);
  const rows = await db.all(
    `SELECT ${alias ? alias + '.*' : '*'} FROM properties ${alias} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: cnt };
}

module.exports = {
  COLUMNS,
  findById: (id) => db.get('SELECT * FROM properties WHERE id = ?', [id]),

  /** Visible in the mobile app: approved, active, not private. */
  listPublic({ type, city, minPrice, maxPrice, bedrooms, sort, q, limit, offset }) {
    const where = ['is_private = 0', 'is_active = 1', "approval = 'approved'"];
    const params = [];
    if (type && type !== 'all') { where.push('property_type = ?'); params.push(String(type)); }
    if (city) { where.push('city = ?'); params.push(String(city)); }
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(parseFloat(minPrice))) { where.push('price >= ?'); params.push(parseFloat(minPrice)); }
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(parseFloat(maxPrice))) { where.push('price <= ?'); params.push(parseFloat(maxPrice)); }
    if (bedrooms !== undefined && bedrooms !== '' && !Number.isNaN(parseInt(bedrooms, 10))) { where.push('bedrooms = ?'); params.push(parseInt(bedrooms, 10)); }
    if (q && String(q).trim()) {
      where.push(`(title LIKE ? ${esc()} OR area LIKE ? ${esc()} OR city LIKE ? ${esc()} OR address LIKE ? ${esc()})`);
      const t = likeTerm(q);
      params.push(t, t, t, t);
    }
    return page(`WHERE ${where.join(' AND ')}`, params, PUBLIC_ORDER[sort] || PUBLIC_ORDER.newest, limit, offset);
  },
  findPublicById: (id) => db.get("SELECT * FROM properties WHERE id = ? AND is_active = 1 AND approval = 'approved'", [id]),

  listByDealer(uid, { type, status, city }, limit, offset) {
    const where = ['dealer_firebase_uid = ?'];
    const params = [uid];
    if (type) { where.push('property_type = ?'); params.push(String(type)); }
    if (status) { where.push('status = ?'); params.push(String(status)); }
    if (city) { where.push('city = ?'); params.push(String(city)); }
    return page(`WHERE ${where.join(' AND ')}`, params, 'created_at DESC', limit, offset);
  },

  /** Admin list / export filter. */
  adminWhere(q) {
    const where = [];
    const params = [];
    if (q.q && String(q.q).trim()) {
      where.push(`(p.title LIKE ? ${esc()} OR p.city LIKE ? ${esc()} OR p.area LIKE ? ${esc()} OR p.dealer_name LIKE ? ${esc()})`);
      const t = likeTerm(q.q);
      params.push(t, t, t, t);
    }
    for (const [k, col] of [['type', 'property_type'], ['city', 'city'], ['approval', 'approval'], ['dealer', 'dealer_firebase_uid'], ['status', 'status']]) {
      if (q[k]) { where.push(`p.${col} = ?`); params.push(String(q[k])); }
    }
    if (q.active !== undefined && q.active !== '') { where.push('p.is_active = ?'); params.push(toBool(q.active) ? 1 : 0); }
    if (q.featured !== undefined && q.featured !== '') { where.push('p.is_featured = ?'); params.push(toBool(q.featured) ? 1 : 0); }
    return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
  },
  listAdmin(q, { sort, dir, limit, offset }) {
    const { clause, params } = this.adminWhere(q);
    return page(clause, params, orderBy(sort, dir, ADMIN_SORTS, 'p.created_at'), limit, offset, 'p');
  },
  exportRows(q, max = 20000) {
    const { clause, params } = this.adminWhere(q);
    return db.all(`SELECT p.* FROM properties p ${clause} ORDER BY p.created_at DESC LIMIT ${Math.trunc(max)}`, params);
  },

  /** row: { column: value } – only whitelisted columns are used. */
  async insert(row) {
    const cols = COLUMNS.filter((c) => c in row);
    const r = await db.run(
      `INSERT INTO properties (${cols.join(', ')}, created_at, updated_at) VALUES (${cols.map(() => '?').join(', ')}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      cols.map((c) => row[c])
    );
    return r.lastInsertRowid;
  },
  async update(id, row) {
    const cols = COLUMNS.filter((c) => c in row);
    if (!cols.length) return;
    await db.run(`UPDATE properties SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [...cols.map((c) => row[c]), id]);
  },
  remove: (id) => db.run('DELETE FROM properties WHERE id = ?', [id]),
  removeByDealer: (uid) => db.run('DELETE FROM properties WHERE dealer_firebase_uid = ?', [uid]),
  recentByDealer: (uid, n = 50) =>
    db.all(`SELECT id, title, city, price, approval, is_active, created_at FROM properties WHERE dealer_firebase_uid = ? ORDER BY created_at DESC LIMIT ${Math.trunc(n)}`, [uid]),
};
