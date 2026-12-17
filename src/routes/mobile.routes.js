/** Routes used by the Flutter mobile app (/api/*). */
const express = require('express');
const firebaseAuth = require('../middleware/firebaseAuth');
const media = require('../providers/media');
const properties = require('../controllers/mobile/properties.controller');
const dealer = require('../controllers/mobile/dealerProperties.controller');
const notifications = require('../controllers/mobile/notifications.controller');
const users = require('../controllers/mobile/users.controller');
const settings = require('../controllers/mobile/settings.controller');

const r = express.Router();

// public
r.get('/settings', settings.publicSettings);
r.get('/properties', properties.index);
r.get('/properties/:id', properties.show);

// authenticated (Firebase ID token)
r.get('/users/me', firebaseAuth, users.me);
r.put('/users/me', firebaseAuth, users.updateMe);
r.post('/uploads/signature', firebaseAuth, dealer.signature);
r.post('/properties', firebaseAuth, media.uploadMiddleware, dealer.store);
r.get('/dealer/properties', firebaseAuth, dealer.index);
r.patch('/dealer/properties/:id', firebaseAuth, dealer.update);
r.delete('/dealer/properties/:id', firebaseAuth, dealer.destroy);
r.post('/notifications/register-token', firebaseAuth, notifications.registerToken);
r.get('/notifications/token/:firebaseUid', firebaseAuth, notifications.getTokenByUid);
r.post('/notifications/send-chat', firebaseAuth, notifications.sendChat);

module.exports = r;
