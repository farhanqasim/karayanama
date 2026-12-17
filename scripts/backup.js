/**
 * Export every table to a JSON file (works with any DB_DRIVER):
 *   npm run backup                 -> backup-YYYYMMDD-HHMMSS.json
 *   npm run backup -- my.json
 * Use it with the env of the OLD database, then `npm run restore` with the env of the NEW one.
 */
const fs = require('fs');
const db = require('../src/db');
const { migrate } = require('../src/db/schema');
const { TABLE_ORDER } = require('./_tables');

(async () => {
  await migrate();
  const out = { exported_at: new Date().toISOString(), driver: db.name, tables: {} };
  for (const t of TABLE_ORDER) out.tables[t] = await db.all(`SELECT * FROM ${t}`);
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const file = process.argv[2] || `backup-${stamp.slice(0, 8)}-${stamp.slice(8)}.json`;
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`Wrote ${file}:`, Object.entries(out.tables).map(([k, v]) => `${k}=${v.length}`).join(', '));
  await db.close();
  process.exit(0);
})().catch((e) => { console.error('Backup failed:', e.message); process.exit(1); });
