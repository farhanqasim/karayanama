/**
 * Create (or reset) a super admin:
 *   ADMIN_SEED_EMAIL=you@example.com ADMIN_SEED_PASSWORD='LongPassw0rd!' npm run seed:admin
 */
const config = require('../src/config');
const db = require('../src/db');
const admins = require('../src/repositories/admins.repo');
const auth = require('../src/services/adminAuth.service');
const { migrate } = require('../src/db/schema');

(async () => {
  const { seedEmail: email, seedPassword: password, seedName } = config.admin;
  if (!email || password.length < 10) {
    console.error('Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (min 10 chars).');
    process.exit(1);
  }
  await migrate();
  const hash = await auth.hashPassword(password);
  const existing = await admins.findByEmail(email);
  if (existing) {
    await admins.resetSuper(existing.id, hash);
    console.log('Super admin updated:', email);
  } else {
    await admins.create({ email, name: seedName, passwordHash: hash, role: 'super_admin' });
    console.log('Super admin created:', email);
  }
  await db.close();
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
