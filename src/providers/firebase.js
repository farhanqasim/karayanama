/**
 * src/providers/firebase.js – Firebase Admin SDK (auth, FCM push, Firestore chats).
 * Credentials come from config: FIREBASE_SERVICE_ACCOUNT_JSON (hosting/Vercel) or FIREBASE_CREDENTIALS (file path).
 */
const path = require('path');
const admin = require('firebase-admin');
const config = require('../config');

let _app;

function loadServiceAccount() {
  const { serviceAccountJson, credentialsPath } = config.firebase;
  if (serviceAccountJson) {
    const sa = JSON.parse(serviceAccountJson);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    return sa;
  }
  if (credentialsPath) return require(path.resolve(credentialsPath));
  throw new Error('Firebase credentials not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CREDENTIALS.');
}

function getFirebaseApp() {
  if (!_app) _app = admin.initializeApp({ credential: admin.credential.cert(loadServiceAccount()) });
  return _app;
}

module.exports = {
  getAuth: () => (getFirebaseApp(), admin.auth()),
  getMessaging: () => (getFirebaseApp(), admin.messaging()),
  getFirestore: () => (getFirebaseApp(), admin.firestore()),
};
