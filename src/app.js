/**
 * src/app.js – builds the Express app. Contains no hosting-specific code:
 *   Vercel      -> api/index.js   (exports the app as a serverless function)
 *   Own server  -> src/server.js  (app.listen + graceful shutdown)
 */
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const db = require('./db');
const { ensureSchema } = require('./db/schema');
const cors = require('./middleware/cors');
const maintenance = require('./middleware/maintenance');
const { notFound, errorHandler } = require('./middleware/errors');
const mobileRoutes = require('./routes/mobile.routes');
const adminRoutes = require('./routes/admin.routes');

function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Liveness: no database needed.
  app.get('/api/health', (_req, res) => res.json({ success: true }));

  // Everything below needs the database (schema is created/updated on first request).
  app.use(async (_req, _res, next) => { try { await ensureSchema(); next(); } catch (e) { next(e); } });

  // Readiness: proves the database connection works.
  app.get('/api/health/ready', async (_req, res, next) => {
    try { await db.get('SELECT 1 AS ok'); res.json({ success: true, database: db.name }); } catch (e) { next(e); }
  });

  app.use('/api', rateLimit({
    windowMs: config.rateLimit.windowMs, limit: config.rateLimit.max, standardHeaders: true, legacyHeaders: false,
    message: { success: false, message: 'Too many requests' },
  }));

  app.use('/api/admin', adminRoutes);           // never blocked by maintenance mode
  app.use('/api', maintenance, mobileRoutes);   // mobile app API

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
