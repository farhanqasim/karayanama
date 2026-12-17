/**
 * SQLite-compatible adapter (libSQL): a local file OR a hosted Turso database.
 * Works on Vercel (Turso) and on your own server (file or Turso).
 */
const path = require('path');
const fs = require('fs');
const { createClient } = require('@libsql/client');
const config = require('../../config');

let _client = null;

function resolveUrl() {
  const c = config.db.libsql;
  if (c.url) return c.url;
  if (config.isVercel) throw new Error('TURSO_DATABASE_URL is not set. Vercel has no persistent disk.');
  const file = c.file || path.join(__dirname, '..', '..', '..', 'data', 'local.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return `file:${file}`;
}

function client() {
  if (!_client) _client = createClient({ url: resolveUrl(), authToken: config.db.libsql.authToken });
  return _client;
}

const clean = (args) => args.map((a) => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a));
const normalize = (row) => {
  const out = {};
  for (const k of Object.keys(row)) out[k] = typeof row[k] === 'bigint' ? Number(row[k]) : row[k];
  return out;
};

async function all(sql, args = []) {
  const rs = await client().execute({ sql, args: clean(args) });
  return rs.rows.map(normalize);
}
async function get(sql, args = []) { return (await all(sql, args))[0]; }
async function run(sql, args = []) {
  const rs = await client().execute({ sql, args: clean(args) });
  return { changes: rs.rowsAffected, lastInsertRowid: rs.lastInsertRowid !== undefined ? Number(rs.lastInsertRowid) : null };
}

/** SQL differences between database engines live here – nowhere else. */
const dialect = {
  name: 'sqlite',
  insertIgnore: 'INSERT OR IGNORE INTO',
  likeEscape: "ESCAPE '\\'",
  sinceDays: (n) => `datetime('now', '-${Math.trunc(n)} days')`,
  upsertSetting: 'INSERT INTO settings (`key`, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(`key`) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP',
  types: {
    id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    str: () => 'TEXT',
    text: 'TEXT',
    int: 'INTEGER',
    real: 'REAL',
    bool: 'INTEGER',
    datetime: 'DATETIME',
  },
  tableOptions: '',
};

async function columns(table) {
  return (await all(`PRAGMA table_info(${table})`)).map((c) => c.name);
}
async function ensureIndex(name, table, cols) {
  await run(`CREATE INDEX IF NOT EXISTS ${name} ON ${table}(${cols})`);
}
async function close() { if (_client) { _client.close(); _client = null; } }

module.exports = { name: 'libsql', dialect, all, get, run, columns, ensureIndex, close };
