/** Verifies the Firebase ID token, creates the user row on first sight and rejects blocked users. */
const firebase = require('../providers/firebase');
const users = require('../repositories/users.repo');

const SEEN_THROTTLE_MS = 10 * 60 * 1000;

module.exports = async function firebaseAuth(req, res, next) {
  const match = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ success: false, message: 'Unauthorized: missing Bearer token' });

  let decoded;
  try {
    decoded = await firebase.getAuth().verifyIdToken(match[1].trim());
  } catch (err) {
    if (/credentials not configured/i.test(err.message)) return next(err);
    return res.status(401).json({ success: false, message: 'Unauthorized: invalid token' });
  }

  try {
    const uid = decoded.uid;
    let user = await users.findByFirebaseUid(uid);
    if (!user) {
      const email = (decoded.email || `${uid}@firebase.local`).toLowerCase();
      await users.insertIfMissing({ uid, name: decoded.name || 'User', email, phone: decoded.phone_number });
      user = await users.findByFirebaseUid(uid);
      if (!user) {
        // email already used by another row: fall back to a synthetic address
        await users.insertIfMissing({ uid, name: decoded.name || 'User', email: `${uid}@firebase.local`, phone: decoded.phone_number });
        user = await users.findByFirebaseUid(uid);
      }
    } else {
      const seen = user.last_seen_at ? Date.parse(`${String(user.last_seen_at).replace(' ', 'T')}Z`) : 0;
      if (!seen || Date.now() - seen > SEEN_THROTTLE_MS) await users.touchLastSeen(user.id);
    }

    if (user.status === 'blocked') {
      return res.status(403).json({ success: false, message: 'Your account has been blocked. Please contact support.' });
    }
    req.firebaseUid = uid;
    req.user = user;
    next();
  } catch (err) { next(err); }
};
