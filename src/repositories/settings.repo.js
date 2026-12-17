/** All SQL for `settings` (key/value). */
const db = require('../db');

module.exports = {
  all: () => db.all('SELECT `key`, value FROM settings'),
  upsert: (key, value) => db.run(db.dialect.upsertSetting, [key, String(value)]),
};
