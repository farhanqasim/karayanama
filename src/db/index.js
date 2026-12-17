/**
 * src/db/index.js – picks the database adapter from DB_DRIVER.
 * To support another engine: add src/db/adapters/<name>.js with the same exports
 * (all, get, run, columns, ensureIndex, close, dialect) and list it here.
 */
const config = require('../config');

const ADAPTERS = { libsql: './adapters/libsql', mysql: './adapters/mysql' };
const path = ADAPTERS[config.db.driver];
if (!path) throw new Error(`Unknown DB_DRIVER "${config.db.driver}". Use one of: ${Object.keys(ADAPTERS).join(', ')}`);

module.exports = require(path);
