/**
 * src/config/index.js
 * The ONLY place that reads process.env. Every other module imports this file.
 * Change a setting here (or in the environment) and the whole app follows.
 */
require('dotenv').config();

const env = process.env;
const list = (v) => (v || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
const int = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);

const config = {
  nodeEnv: env.NODE_ENV || 'development',
  isVercel: Boolean(env.VERCEL),
  port: int(env.PORT, 3000),
  /** Set ALLOW_INCOMPLETE_CONFIG=true to let a production server start despite config problems. */
  allowIncompleteConfig: env.ALLOW_INCOMPLETE_CONFIG === 'true',

  /** Number of reverse proxies in front of the app (Vercel/nginx = 1). Needed for correct client IPs. */
  trustProxy: int(env.TRUST_PROXY, 1),

  cors: {
    origins: list(env.CORS_ORIGINS),
  },

  rateLimit: {
    windowMs: int(env.RATE_LIMIT_WINDOW_MS, 60 * 1000),
    max: int(env.RATE_LIMIT_MAX, 300),
  },

  /** DB_DRIVER: "libsql" (SQLite file / Turso)  or  "mysql" (MySQL / MariaDB) */
  db: {
    driver: (env.DB_DRIVER || 'libsql').toLowerCase(),
    libsql: {
      url: env.TURSO_DATABASE_URL || '',
      authToken: env.TURSO_AUTH_TOKEN || undefined,
      file: env.DB_PATH || '', // local file used when no URL is given
    },
    mysql: {
      url: env.MYSQL_URL || '',
      host: env.MYSQL_HOST || 'localhost',
      port: int(env.MYSQL_PORT, 3306),
      user: env.MYSQL_USER || '',
      password: env.MYSQL_PASSWORD || '',
      database: env.MYSQL_DATABASE || '',
      poolSize: int(env.MYSQL_POOL_SIZE, env.VERCEL ? 1 : 10),
      ssl: env.MYSQL_SSL === 'true',
    },
  },

  firebase: {
    serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
    credentialsPath: env.FIREBASE_CREDENTIALS || '',
  },

  /** MEDIA_DRIVER: only "cloudinary" is implemented. Add more under src/providers/media/. */
  media: {
    driver: (env.MEDIA_DRIVER || 'cloudinary').toLowerCase(),
    cloudinary: {
      cloudName: env.CLOUDINARY_CLOUD_NAME || '',
      apiKey: env.CLOUDINARY_API_KEY || '',
      apiSecret: env.CLOUDINARY_API_SECRET || '',
    },
    /** Max size of a file uploaded THROUGH this server (direct-to-Cloudinary has no such limit). */
    maxImageBytes: int(env.MAX_IMAGE_BYTES, 10 * 1024 * 1024),
    maxVideoBytes: int(env.MAX_VIDEO_BYTES, env.VERCEL ? 4 * 1024 * 1024 : 100 * 1024 * 1024),
  },

  admin: {
    jwtSecret: env.ADMIN_JWT_SECRET || '',
    jwtExpiresIn: env.ADMIN_JWT_EXPIRES_IN || '8h',
    seedEmail: (env.ADMIN_SEED_EMAIL || '').trim().toLowerCase(),
    seedPassword: env.ADMIN_SEED_PASSWORD || '',
    seedName: env.ADMIN_SEED_NAME || 'Super Admin',
    maxFailedLogins: int(env.ADMIN_MAX_FAILED_LOGINS, 5),
    lockMinutes: int(env.ADMIN_LOCK_MINUTES, 15),
  },
};

/** Returns a list of problems that would stop the app from working. Called at server boot. */
config.problems = () => {
  const p = [];
  if (!config.admin.jwtSecret || config.admin.jwtSecret.length < 32) p.push('ADMIN_JWT_SECRET must be at least 32 characters');
  if (!config.firebase.serviceAccountJson && !config.firebase.credentialsPath) p.push('Firebase credentials missing (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CREDENTIALS)');
  const c = config.media.cloudinary;
  if (!c.cloudName || !c.apiKey || !c.apiSecret) p.push('Cloudinary credentials missing');
  if (config.db.driver === 'mysql') {
    const m = config.db.mysql;
    if (!m.url && (!m.user || !m.database)) p.push('MySQL settings missing (MYSQL_URL or MYSQL_USER/MYSQL_DATABASE)');
  }
  if (config.isVercel && config.db.driver === 'libsql' && !config.db.libsql.url) p.push('TURSO_DATABASE_URL is required on Vercel (no persistent disk)');
  return p;
};

module.exports = config;
