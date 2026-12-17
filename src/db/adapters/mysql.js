/**
 * MySQL / MariaDB adapter (own hosting, cPanel, VPS, managed MySQL).
 * Needs the `mysql2` package (already in dependencies).
 */
const config = require('../../config');

let _pool = null;

function pool() {
  if (_pool) return _pool;
  const mysql = require('mysql2/promise');
  const m = config.db.mysql;
  const common = {
    waitForConnections: true,
    connectionLimit: m.poolSize,
    charset: 'utf8mb4',
    dateStrings: true, // return DATETIME as 'YYYY-MM-DD HH:MM:SS' strings (same shape as SQLite)
    timezone: 'Z',
    decimalNumbers: true,
  };
  _pool = m.url
    ? mysql.createPool({ uri: m.url, ...common })
    : mysql.createPool({
        host: m.host, port: m.port, user: m.user, password: m.password, database: m.database,
        ssl: m.ssl ? { rejectUnauthorized: true } : undefined, ...common,
      });
  // Keep CURRENT_TIMESTAMP in UTC, like SQLite.
  _pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  return _pool;
}

const clean = (args) => args.map((a) => (a === undefined ? null : a));

async function all(sql, args = []) {
  const [rows] = await pool().query(sql, clean(args));
  return Array.isArray(rows) ? rows.map((r) => ({ ...r })) : [];
}
async function get(sql, args = []) { return (await all(sql, args))[0]; }
async function run(sql, args = []) {
  const [res] = await pool().query(sql, clean(args));
  return { changes: res.affectedRows, lastInsertRowid: res.insertId || null };
}

const dialect = {
  name: 'mysql',
  insertIgnore: 'INSERT IGNORE INTO',
  likeEscape: "ESCAPE '\\\\'",
  sinceDays: (n) => `(UTC_TIMESTAMP() - INTERVAL ${Math.trunc(n)} DAY)`,
  upsertSetting: 'INSERT INTO settings (`key`, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = CURRENT_TIMESTAMP',
  types: {
    id: 'INT AUTO_INCREMENT PRIMARY KEY',
    str: (n = 255) => `VARCHAR(${n})`,
    text: 'TEXT',
    int: 'INT',
    real: 'DOUBLE',
    bool: 'TINYINT(1)',
    datetime: 'DATETIME',
  },
  tableOptions: ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};

async function columns(table) {
  const rows = await all(
    'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
    [table]
  );
  return rows.map((r) => r.name);
}
async function ensureIndex(name, table, cols) {
  const rows = await all(
    'SELECT 1 AS x FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
    [table, name]
  );
  if (!rows.length) await run(`CREATE INDEX ${name} ON ${table}(${cols})`);
}
async function close() { if (_pool) { await _pool.end(); _pool = null; } }

module.exports = { name: 'mysql', dialect, all, get, run, columns, ensureIndex, close };
