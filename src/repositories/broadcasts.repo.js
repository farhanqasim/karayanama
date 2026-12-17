/** All SQL for `broadcasts` (push notification history). */
const db = require('../db');

module.exports = {
  async insert({ title, body, audience, target, sent, failed, adminId, adminEmail }) {
    const r = await db.run(
      'INSERT INTO broadcasts (title, body, audience, target_count, sent_count, failed_count, admin_id, admin_email) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [title, body, audience, target, sent, failed, adminId, adminEmail]
    );
    return r.lastInsertRowid;
  },
  async list(limit, offset) {
    const { c } = await db.get('SELECT COUNT(*) AS c FROM broadcasts');
    const rows = await db.all('SELECT * FROM broadcasts ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?', [limit, offset]);
    return { rows, total: c };
  },
  count: async () => (await db.get('SELECT COUNT(*) AS c FROM broadcasts')).c,
};
