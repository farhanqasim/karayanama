/** Create / update database tables:  npm run migrate  (the app also does this on startup). */
const db = require('../src/db');
const { migrate } = require('../src/db/schema');

migrate()
  .then(() => { console.log(`Migration complete (${db.name})`); return db.close(); })
  .then(() => process.exit(0))
  .catch((err) => { console.error('Migration failed:', err.message); process.exit(1); });
