/** All SQL for `audit_logs`. */
const db = require('../db');
const { likeTerm } = require('../utils/helpers');

module.exports = {
  insert: ({ adminId, adminEmail, action, entity, entityId, details, ip }) =>
    db.run('INSERT INTO audit_logs (admin_id, admin_email, action, entity, entity_id, details, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [adminId, adminEmail, action, entity, entityId, details, ip]),

  async list({ action, entity, q }, limit, offset) {
    const where = [];
    const params = [];
    if (action) { where.push('action = ?'); params.push(String(action)); }
    if (entity) { where.push('entity = ?'); params.push(String(entity)); }
    if (q) {
      const esc = db.dialect.likeEscape;
      where.push(`(admin_email LIKE ? ${esc} OR details LIKE ? ${esc})`);
      const t = likeTerm(q);
      params.push(t, t);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { c } = await db.get(`SELECT COUNT(*) AS c FROM audit_logs ${clause}`, params);
    const rows = await db.all(`SELECT * FROM audit_logs ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    return { rows, total: c };
  },
};
