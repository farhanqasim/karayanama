/** All SQL for the `users` table. */
const db = require('../db');
const { likeTerm, orderBy } = require('../utils/helpers');

const SORTS = { created: 'u.created_at', name: 'u.name', email: 'u.email', last_seen: 'u.last_seen_at', properties: 'property_count' };
const LIST_SELECT = `SELECT u.id, u.firebase_uid, u.name, u.email, u.phone, u.role, u.status, u.blocked_reason,
  u.last_seen_at, u.created_at, (u.fcm_token IS NOT NULL) AS has_push,
  (SELECT COUNT(*) FROM properties p WHERE p.dealer_firebase_uid = u.firebase_uid) AS property_count
  FROM users u`;

function whereFor({ q, role, status }) {
  const where = [];
  const params = [];
  if (q && String(q).trim()) {
    const esc = db.dialect.likeEscape;
    where.push(`(u.name LIKE ? ${esc} OR u.email LIKE ? ${esc} OR u.phone LIKE ? ${esc})`);
    const t = likeTerm(q);
    params.push(t, t, t);
  }
  if (role) { where.push('u.role = ?'); params.push(String(role)); }
  if (status) { where.push('u.status = ?'); params.push(String(status)); }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  findById: (id) => db.get('SELECT * FROM users WHERE id = ?', [id]),
  findByFirebaseUid: (uid) => db.get('SELECT * FROM users WHERE firebase_uid = ?', [uid]),
  findDetail: (id) => db.get(`${LIST_SELECT} WHERE u.id = ?`, [id]),

  async insertIfMissing({ uid, name, email, phone }) {
    return db.run(
      `${db.dialect.insertIgnore} users (firebase_uid, name, email, phone, last_seen_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [uid, name, email, phone || null]
    );
  },
  touchLastSeen: (id) => db.run('UPDATE users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?', [id]),

  updateOwnProfile: (id, { role, name, phone }) =>
    db.run(
      'UPDATE users SET role = COALESCE(?, role), name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [role ?? null, name ?? null, phone ?? null, id]
    ),

  updateFcmToken: (uid, token) =>
    db.run('UPDATE users SET fcm_token = ?, updated_at = CURRENT_TIMESTAMP WHERE firebase_uid = ?', [token, uid]),
  getFcmToken: (uid) => db.get('SELECT fcm_token FROM users WHERE firebase_uid = ?', [uid]),
  clearFcmToken: (token) => db.run('UPDATE users SET fcm_token = NULL WHERE fcm_token = ?', [token]),

  /** Active users with a push token, filtered by audience: all | tenant | dealer | user */
  async fcmTokens({ audience, userId }) {
    if (audience === 'user') {
      return db.all("SELECT fcm_token FROM users WHERE id = ? AND status = 'active' AND fcm_token IS NOT NULL", [userId]);
    }
    if (audience === 'all') return db.all("SELECT fcm_token FROM users WHERE status = 'active' AND fcm_token IS NOT NULL");
    return db.all("SELECT fcm_token FROM users WHERE status = 'active' AND fcm_token IS NOT NULL AND role = ?", [audience]);
  },

  async search({ filters, sort, dir, limit, offset }) {
    const { clause, params } = whereFor(filters);
    const { cnt } = await db.get(`SELECT COUNT(*) AS cnt FROM users u ${clause}`, params);
    const rows = await db.all(
      `${LIST_SELECT} ${clause} ORDER BY ${orderBy(sort, dir, SORTS, 'u.created_at')} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    return { rows, total: cnt };
  },
  /** For CSV export */
  exportRows(filters, max = 20000) {
    const { clause, params } = whereFor(filters);
    return db.all(`${LIST_SELECT} ${clause} ORDER BY u.created_at DESC LIMIT ${Math.trunc(max)}`, params);
  },

  updateFields(id, fields) {
    const keys = Object.keys(fields);
    if (!keys.length) return Promise.resolve();
    return db.run(
      `UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [...keys.map((k) => fields[k]), id]
    );
  },
  setBlocked: (id, blocked, reason) =>
    db.run('UPDATE users SET status = ?, blocked_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [blocked ? 'blocked' : 'active', reason, id]),
  remove: (id) => db.run('DELETE FROM users WHERE id = ?', [id]),

  importFromFirebase: ({ uid, name, email, phone, disabled }) =>
    db.run(`${db.dialect.insertIgnore} users (firebase_uid, name, email, phone, status) VALUES (?, ?, ?, ?, ?)`, [uid, name, email, phone || null, disabled ? 'blocked' : 'active']),

  count: async (where = '', args = []) => (await db.get(`SELECT COUNT(*) AS c FROM users ${where}`, args)).c,
};
