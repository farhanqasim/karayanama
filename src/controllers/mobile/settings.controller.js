/** Public subset of app settings for the mobile app. */
const settings = require('../../services/settings.service');

module.exports = {
  async publicSettings(_req, res, next) {
    try {
      const s = await settings.getAll();
      res.json({ success: true, data: { app_name: s.app_name, support_email: s.support_email, support_phone: s.support_phone, maintenance_mode: s.maintenance_mode === 'true' } });
    } catch (e) { next(e); }
  },
};
