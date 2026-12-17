/**
 * Import a backup made by `npm run backup` into the CURRENT database (any DB_DRIVER).
 *   npm run restore -- backup-20261214-101500.json
 * Existing rows with the same id are left untouched, so it is safe to run twice.
 */
const fs = require('fs');
const db = require('../src/db');
const { migrate } = require('../src/db/schema');
const { TABLE_ORDER } = require('./_tables');

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Usage: npm run restore -- <backup.json>'); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  await migrate();
  for (const t of TABLE_ORDER) {
    const rows = (data.tables && data.tables[t]) || [];
    if (!rows.length) continue;
    const known = await db.columns(t);
    let inserted = 0;
    for (const row of rows) {
      const cols = Object.keys(row).filter((c) => known.includes(c));
      const r = await db.run(`${db.dialect.insertIgnore} ${t} (${cols.map((c) => (c === 'key' ? '`key`' : c)).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
      inserted += r.changes;
    }
    console.log(`${t}: ${inserted} inserted, ${rows.length - inserted} already present`);
  }
  await db.close();
  process.exit(0);
})().catch((e) => { console.error('Restore failed:', e.message); process.exit(1); });
