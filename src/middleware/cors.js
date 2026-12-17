/** CORS allow-list from CORS_ORIGINS. Mobile apps send no Origin header and are always allowed. */
const config = require('../config');

module.exports = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const { origins } = config.cors;
    const ok = origins.includes(origin) || (!origins.length && !config.isVercel && /^https?:\/\/localhost(:\d+)?$/.test(origin));
    if (ok) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
    } else if (req.method === 'OPTIONS') {
      return res.sendStatus(403);
    }
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
};
