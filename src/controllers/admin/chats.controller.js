/** Read/moderate chats stored in Firestore (collection `conversations`). */
const firebase = require('../../providers/firebase');
const { logAction } = require('../../services/audit.service');

const iso = (t) => (t && typeof t.toDate === 'function' ? t.toDate().toISOString() : null);

async function list(req, res, next) {
  try {
    const fs = firebase.getFirestore();
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    let q = fs.collection('conversations').orderBy('lastMessageTime', 'desc').limit(limit);
    if (req.query.participant) {
      q = fs.collection('conversations').where('participants', 'array-contains', String(req.query.participant)).orderBy('lastMessageTime', 'desc').limit(limit);
    }
    if (req.query.cursor) {
      const snap = await fs.collection('conversations').doc(String(req.query.cursor)).get();
      if (snap.exists) q = q.startAfter(snap);
    }
    const snap = await q.get();
    const data = snap.docs.map((d) => {
      const c = d.data();
      return {
        id: d.id, participants: c.participants || [], participant_names: c.participantNames || {},
        last_message: c.lastMessage || '', last_message_type: c.lastMessageType || 'text',
        last_message_time: iso(c.lastMessageTime), created_at: iso(c.createdAt),
      };
    });
    res.json({ success: true, data, next_cursor: data.length === limit ? data[data.length - 1].id : null });
  } catch (err) { next(err); }
}

async function messages(req, res, next) {
  try {
    const snap = await firebase.getFirestore().collection('conversations').doc(req.params.id).collection('messages').orderBy('timestamp', 'asc').limit(500).get();
    const data = snap.docs.map((d) => {
      const m = d.data();
      const audio = m.type === 'audio' || m.type === 'MessageType.audio';
      return { id: d.id, sender_id: m.senderId, sender_name: m.senderName, type: audio ? 'audio' : 'text', content: audio ? '[voice note]' : m.content, timestamp: iso(m.timestamp) || m.timestamp || null };
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function removeMessage(req, res, next) {
  try {
    await firebase.getFirestore().collection('conversations').doc(req.params.id).collection('messages').doc(req.params.messageId).delete();
    await logAction(req, 'delete_message', 'conversation', req.params.id, { messageId: req.params.messageId });
    res.json({ success: true });
  } catch (err) { next(err); }
}

async function removeConversation(req, res, next) {
  try {
    const fs = firebase.getFirestore();
    await fs.recursiveDelete(fs.collection('conversations').doc(req.params.id));
    await logAction(req, 'delete_conversation', 'conversation', req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
}

module.exports = { list, messages, removeMessage, removeConversation };
