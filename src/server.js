/**
 * src/server.js – long-running server for your own hosting (VPS, cPanel Node.js app, Docker, PM2).
 * Not used on Vercel (see api/index.js).
 */
const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const { ensureSchema } = require('./db/schema');

async function start() {
  const problems = config.problems();
  problems.forEach((p) => console.warn(`[config] ${p}`));
  if (problems.length && config.nodeEnv === 'production' && !config.allowIncompleteConfig) {
    console.error('Refusing to start in production with an incomplete configuration. Fix the items above (or set ALLOW_INCOMPLETE_CONFIG=true).');
    process.exit(1);
  }

  await ensureSchema(); // create / update tables before accepting traffic
  const server = createApp().listen(config.port, () => console.log(`Karayanama API listening on port ${config.port} (db: ${db.name})`));

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => { await db.close().catch(() => {}); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  return server;
}

if (require.main === module) {
  start().catch((err) => { console.error('Failed to start:', err); process.exit(1); });
}

module.exports = { start };
