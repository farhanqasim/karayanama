/** All /api/admin/* routes. Everything except login requires a valid admin token + permission. */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { adminAuth, requirePermission: need } = require('../middleware/adminAuth');
const media = require('../providers/media');

const auth = require('../controllers/admin/auth.controller');
const dash = require('../controllers/admin/dashboard.controller');
const users = require('../controllers/admin/users.controller');
const props = require('../controllers/admin/properties.controller');
const chats = require('../controllers/admin/chats.controller');
const notif = require('../controllers/admin/notifications.controller');
const settings = require('../controllers/admin/settings.controller');
const admins = require('../controllers/admin/admins.controller');
const logs = require('../controllers/admin/logs.controller');

const r = express.Router();

r.post('/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts, please try later' } }), auth.login);

r.use(adminAuth);

// account
r.get('/auth/me', auth.me);
r.post('/auth/logout', auth.logout);
r.put('/auth/profile', auth.updateProfile);
r.put('/auth/password', auth.changePassword);

// dashboard & reports
r.get('/dashboard', need('dashboard.view'), dash.dashboard);
r.get('/analytics', need('dashboard.view'), dash.analytics);
r.get('/reports/properties', need('reports.view'), dash.propertyReport);
r.get('/reports/export/:kind', need('reports.view'), dash.exportCsv);

// users
r.get('/users', need('users.view'), users.list);
r.post('/users/sync-firebase', need('users.manage'), users.syncFirebase);
r.get('/users/:id', need('users.view'), users.getOne);
r.patch('/users/:id', need('users.manage'), users.update);
r.post('/users/:id/block', need('users.manage'), users.block);
r.post('/users/:id/unblock', need('users.manage'), users.unblock);
r.delete('/users/:id', need('users.manage'), users.remove);

// properties
r.get('/properties', need('properties.view'), props.list);
r.post('/properties', need('properties.manage'), props.create);
r.get('/properties/:id', need('properties.view'), props.getOne);
r.patch('/properties/:id', need('properties.manage'), props.update);
r.post('/properties/:id/approve', need('properties.manage'), props.approve);
r.post('/properties/:id/reject', need('properties.manage'), props.reject);
r.post('/properties/:id/feature', need('properties.manage'), props.toggleFeatured);
r.post('/properties/:id/active', need('properties.manage'), props.toggleActive);
r.delete('/properties/:id', need('properties.manage'), props.remove);
r.post('/uploads/signature', need('properties.manage'), (req, res) => {
  try { res.json({ success: true, data: media.createUploadSignature(req.body && req.body.resource_type) }); }
  catch (e) { res.status(503).json({ success: false, message: 'Media uploads are not configured' }); }
});

// chats
r.get('/chats', need('chats.view'), chats.list);
r.get('/chats/:id/messages', need('chats.view'), chats.messages);
r.delete('/chats/:id/messages/:messageId', need('chats.moderate'), chats.removeMessage);
r.delete('/chats/:id', need('chats.moderate'), chats.removeConversation);

// notifications
r.get('/notifications', need('notifications.send'), notif.list);
r.post('/notifications', need('notifications.send'), notif.send);

// settings
r.get('/settings', need('settings.view'), settings.get);
r.put('/settings', need('settings.manage'), settings.update);

// admins (RBAC management)
r.get('/admins', need('admins.manage'), admins.list);
r.post('/admins', need('admins.manage'), admins.create);
r.patch('/admins/:id', need('admins.manage'), admins.update);
r.delete('/admins/:id', need('admins.manage'), admins.remove);

// audit log
r.get('/logs', need('logs.view'), logs.list);

module.exports = r;
