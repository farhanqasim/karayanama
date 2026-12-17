/** All SQL for the `admins` table. */
const db = require('../db');

module.exports = {
  findById: (id) => db.get('SELECT * FROM admins WHERE id = ?', [id]),
  findByEmail: (email) => db.get('SELECT * FROM admins WHERE email = ?', [email]),
  listAll: () => db.all('SELECT * FROM admins ORDER BY created_at'),
  count: async () => (await db.get('SELECT COUNT(*) AS c FROM admins')).c,
  activeSuperAdminsExcept: async (id) =>
    (await db.get("SELECT COUNT(*) AS c FROM admins WHERE role = 'super_admin' AND is_active = 1 AND id != ?", [id])).c,

  async create({ email, name, passwordHash, role }) {
    const r = await db.run('INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, ?)', [email, name, passwordHash, role]);
    return r.lastInsertRowid;
  },
  /** Generic update; always bumps token_version when `invalidateTokens` is true. */
  async update(id, fields, invalidateTokens = false) {
    const keys = Object.keys(fields);
    const sets = keys.map((k) => `${k} = ?`);
    if (invalidateTokens) sets.push('token_version = token_version + 1');
    if (!sets.length) return;
    sets.push('updated_at = CURRENT_TIMESTAMP');
    await db.run(`UPDATE admins SET ${sets.join(', ')} WHERE id = ?`, [...keys.map((k) => fields[k]), id]);
  },
  recordFailedLogin: (id, attempts, lockedUntil) =>
    db.run('UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE id = ?', [attempts, lockedUntil, id]),
  recordLogin: (id) =>
    db.run('UPDATE admins SET failed_attempts = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [id]),
  bumpTokenVersion: (id) => db.run('UPDATE admins SET token_version = token_version + 1 WHERE id = ?', [id]),
  remove: (id) => db.run('DELETE FROM admins WHERE id = ?', [id]),
  resetSuper: (id, hash) =>
    db.run("UPDATE admins SET password_hash = ?, role = 'super_admin', is_active = 1, failed_attempts = 0, locked_until = NULL, token_version = token_version + 1 WHERE id = ?", [hash, id]),
};
