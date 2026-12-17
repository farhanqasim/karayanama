/**
 * src/db/schema.js – idempotent schema creation + additive column migrations.
 * DDL is generated from db.dialect.types, so the same code builds SQLite and MySQL tables.
 *
 * To add a column later: append it to COLUMNS (existing databases get it automatically).
 * To add a table: add a function to TABLES.
 */
const bcrypt = require('bcryptjs');
const db = require('./index');
const config = require('../config');

const t = db.dialect.types;
const opt = db.dialect.tableOptions;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id ${t.id},
    firebase_uid ${t.str(128)} UNIQUE,
    role ${t.str(20)},
    fcm_token ${t.text},
    name ${t.str(150)} NOT NULL DEFAULT 'User',
    email ${t.str(255)} NOT NULL UNIQUE,
    created_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP,
    updated_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
  `CREATE TABLE IF NOT EXISTS properties (
    id ${t.id},
    dealer_firebase_uid ${t.str(128)} NOT NULL,
    dealer_name ${t.str(150)},
    title ${t.str(255)} NOT NULL,
    description ${t.text},
    property_type ${t.str(50)},
    amount_type ${t.str(50)},
    negotiable ${t.bool} NOT NULL DEFAULT 0,
    status ${t.str(50)},
    city ${t.str(100)},
    area ${t.str(150)},
    address ${t.str(255)},
    size ${t.real},
    size_unit ${t.str(30)},
    price ${t.real},
    bedrooms ${t.int},
    bathrooms ${t.int},
    requirements ${t.text},
    is_private ${t.bool} NOT NULL DEFAULT 0,
    amenities_main ${t.text},
    amenities_rooms ${t.text},
    amenities_community ${t.text},
    amenities_healthcare ${t.text},
    amenities_business ${t.text},
    images ${t.text},
    video ${t.text},
    created_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP,
    updated_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
  `CREATE TABLE IF NOT EXISTS admins (
    id ${t.id},
    email ${t.str(255)} NOT NULL UNIQUE,
    name ${t.str(150)} NOT NULL,
    password_hash ${t.str(255)} NOT NULL,
    role ${t.str(30)} NOT NULL DEFAULT 'moderator',
    is_active ${t.bool} NOT NULL DEFAULT 1,
    failed_attempts ${t.int} NOT NULL DEFAULT 0,
    locked_until ${t.str(40)},
    token_version ${t.int} NOT NULL DEFAULT 0,
    last_login_at ${t.datetime} NULL,
    created_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP,
    updated_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id ${t.id},
    admin_id ${t.int},
    admin_email ${t.str(255)},
    action ${t.str(80)} NOT NULL,
    entity ${t.str(50)},
    entity_id ${t.str(64)},
    details ${t.text},
    ip ${t.str(64)},
    created_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
  `CREATE TABLE IF NOT EXISTS settings (
    \`key\` ${t.str(100)} PRIMARY KEY,
    value ${t.text},
    updated_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
  `CREATE TABLE IF NOT EXISTS broadcasts (
    id ${t.id},
    title ${t.str(150)} NOT NULL,
    body ${t.text} NOT NULL,
    audience ${t.str(20)} NOT NULL DEFAULT 'all',
    target_count ${t.int} NOT NULL DEFAULT 0,
    sent_count ${t.int} NOT NULL DEFAULT 0,
    failed_count ${t.int} NOT NULL DEFAULT 0,
    admin_id ${t.int},
    admin_email ${t.str(255)},
    created_at ${t.datetime} DEFAULT CURRENT_TIMESTAMP
  )${opt}`,
];

/** Columns added after the first release: [table, column, definition] */
const COLUMNS = [
  ['users', 'phone', t.str(30)],
  ['users', 'status', `${t.str(20)} NOT NULL DEFAULT 'active'`],
  ['users', 'blocked_reason', t.str(300)],
  ['users', 'last_seen_at', `${t.datetime} NULL`],
  ['properties', 'approval', `${t.str(20)} NOT NULL DEFAULT 'approved'`],
  ['properties', 'rejection_reason', t.str(300)],
  ['properties', 'is_active', `${t.bool} NOT NULL DEFAULT 1`],
  ['properties', 'is_featured', `${t.bool} NOT NULL DEFAULT 0`],
];

/** [index name, table, columns] */
const INDEXES = [
  ['idx_properties_dealer', 'properties', 'dealer_firebase_uid'],
  ['idx_properties_city', 'properties', 'city'],
  ['idx_properties_type', 'properties', 'property_type'],
  ['idx_properties_created', 'properties', 'created_at'],
  ['idx_properties_listing', 'properties', 'is_private, is_active, approval'],
  ['idx_users_role', 'users', 'role'],
  ['idx_users_status', 'users', 'status'],
  ['idx_audit_created', 'audit_logs', 'created_at'],
];

const DEFAULT_SETTINGS = {
  app_name: 'Karayanama',
  support_email: '',
  support_phone: '',
  require_property_approval: 'false',
  maintenance_mode: 'false',
  max_images_per_property: '20',
};

async function seedAdminIfNeeded() {
  const row = await db.get('SELECT COUNT(*) AS cnt FROM admins');
  if (row.cnt > 0) return;
  const { seedEmail, seedPassword, seedName } = config.admin;
  if (!seedEmail || seedPassword.length < 10) return; // nothing to seed – use `npm run seed:admin`
  const hash = await bcrypt.hash(seedPassword, 12);
  await db.run("INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, 'super_admin')", [seedEmail, seedName, hash]);
}

async function migrate() {
  for (const sql of TABLES) await db.run(sql);

  for (const [table, column, def] of COLUMNS) {
    const cols = await db.columns(table);
    if (!cols.includes(column)) await db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  }

  for (const [name, table, cols] of INDEXES) await db.ensureIndex(name, table, cols);

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.run(`${db.dialect.insertIgnore} settings (\`key\`, value) VALUES (?, ?)`, [key, value]);
  }

  await seedAdminIfNeeded();
}

let _ready = null;
/** Runs the migration once per process; retries on the next call if it failed. */
function ensureSchema() {
  if (!_ready) {
    _ready = migrate().catch((err) => {
      _ready = null;
      throw err;
    });
  }
  return _ready;
}

module.exports = { migrate, ensureSchema };
