/** src/providers/push.js – push notifications (Firebase Cloud Messaging). */
const firebase = require('./firebase');

async function sendToToken(token, { title, body, data = {} }) {
  return firebase.getMessaging().send({ token, notification: { title, body }, data });
}

/** Sends to many tokens (chunks of 500). Returns { sent, failed, deadTokens }. */
async function sendToMany(tokens, { title, body, data = {} }) {
  let sent = 0;
  let failed = 0;
  const deadTokens = [];
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const r = await firebase.getMessaging().sendEachForMulticast({ tokens: chunk, notification: { title, body }, data });
    sent += r.successCount;
    failed += r.failureCount;
    r.responses.forEach((x, idx) => {
      const code = (x.error && x.error.code) || '';
      if (!x.success && /registration-token-not-registered|invalid-registration-token/.test(code)) deadTokens.push(chunk[idx]);
    });
  }
  return { sent, failed, deadTokens };
}

module.exports = { sendToToken, sendToMany };
