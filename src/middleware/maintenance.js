/** Returns 503 to the mobile API while the "maintenance_mode" setting is on. */
const settings = require('../services/settings.service');

module.exports = async (req, res, next) => {
  try {
    if (req.path === '/settings' || !(await settings.getBool('maintenance_mode'))) return next();
    res.status(503).json({ success: false, message: 'The app is under maintenance. Please try again soon.' });
  } catch (e) { next(e); }
};
