/** Push-notification routes for the mobile app. */
const users = require('../../repositories/users.repo');
const push = require('../../providers/push');

async function registerToken(req, res, next) {
  try {
    const { fcm_token } = req.body || {};
    if (!fcm_token || typeof fcm_token !== 'string' || fcm_token.length > 4096) {
      return res.status(422).json({ success: false, message: 'Validation error', errors: { fcm_token: ['The fcm_token field is required.'] } });
    }
    await users.updateFcmToken(req.firebaseUid, fcm_token);
    res.json({ success: true });
  } catch (err) { next(err); }
}

async function getTokenByUid(req, res, next) {
  try {
    const row = await users.getFcmToken(req.params.firebaseUid);
    res.json({ success: true, fcm_token: row ? row.fcm_token : null });
  } catch (err) { next(err); }
}

async function sendChat(req, res, next) {
  try {
    const { recipient_fcm_token, sender_name, message, conversation_id, message_type } = req.body || {};
    const errors = {};
    if (!recipient_fcm_token) errors.recipient_fcm_token = ['Required'];
    if (!sender_name) errors.sender_name = ['Required'];
    if (!message) errors.message = ['Required'];
    if (!conversation_id) errors.conversation_id = ['Required'];
    if (Object.keys(errors).length) return res.status(422).json({ success: false, message: 'Validation error', errors });

    try {
      await push.sendToToken(recipient_fcm_token, {
        title: String(sender_name).slice(0, 100),
        body: message_type === 'audio' ? '🎤 Voice note' : String(message).slice(0, 500),
        data: { conversation_id: String(conversation_id), message_type: String(message_type || 'text') },
      });
      res.json({ success: true });
    } catch (err) {
      if (/credentials not configured/i.test(err.message)) return next(err);
      console.error('FCM send error:', err.message);
      res.status(502).json({ success: false, message: 'Failed to send notification' });
    }
  } catch (err) { next(err); }
}

module.exports = { registerToken, getTokenByUid, sendChat };
