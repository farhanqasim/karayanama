const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

const DB = '/tmp/karayanama-test.db';
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) if (fs.existsSync(f)) fs.unlinkSync(f);
// Run against SQLite by default; DB_DRIVER=mysql (+ MYSQL_* vars) runs the same suite on MySQL/MariaDB.
if (process.env.DB_DRIVER !== 'mysql') process.env.DB_PATH = DB;
Object.assign(process.env, {
  ADMIN_JWT_SECRET: 'x'.repeat(48), ADMIN_SEED_EMAIL: 'root@test.dev',
  ADMIN_SEED_PASSWORD: 'SuperSecret123', CLOUDINARY_CLOUD_NAME: 'democloud',
  CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's', CORS_ORIGINS: 'https://admin.test',
});

// Stub Firebase so dealer/mobile routes can be exercised without credentials.
const fb = require('../src/providers/firebase');
const sent = [];
fb.getAuth = () => ({
  verifyIdToken: async (t) => { if (!t.startsWith('uid-')) throw new Error('bad'); return { uid: t, email: `${t}@x.com`, name: t }; },
  updateUser: async () => ({}), deleteUser: async () => ({}),
});
fb.getMessaging = () => ({ send: async (m) => sent.push(m), sendEachForMulticast: async (m) => ({ successCount: m.tokens.length, failureCount: 0, responses: m.tokens.map(() => ({ success: true })) }) });

const db = require('../src/db');
const app = require('../src/app').createApp();
let base, server, token;
const call = async (method, path, body, headers = {}) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
};
const admin = (m, p, b) => call(m, `/api/admin${p}`, b, { authorization: `Bearer ${token}` });
const dealer = (m, p, b, uid = 'uid-dealer1') => call(m, `/api${p}`, b, { authorization: `Bearer ${uid}` });
const IMG = 'https://res.cloudinary.com/democloud/image/upload/v1/a.jpg';

test.before(async () => {
  for (const t of ['audit_logs', 'broadcasts', 'settings', 'admins', 'properties', 'users']) await db.run(`DROP TABLE IF EXISTS ${t}`); await new Promise((r) => { server = app.listen(0, r); }); base = `http://localhost:${server.address().port}`; });
test.after(async () => { server.close(); await db.close(); });

test('health + 404 + security headers', async () => {
  const h = await call('GET', '/api/health');
  assert.equal((await call('GET', '/api/health/ready')).body.success, true);
  assert.equal(h.status, 200); assert.ok(h.headers.get('x-content-type-options'));
  assert.equal((await call('GET', '/api/nope')).status, 404);
});

test('admin login: bad password, then success; routes protected', async () => {
  assert.equal((await call('GET', '/api/admin/dashboard')).status, 401);
  assert.equal((await call('POST', '/api/admin/auth/login', { email: 'root@test.dev', password: 'wrong' })).status, 401);
  const ok = await call('POST', '/api/admin/auth/login', { email: 'root@test.dev', password: 'SuperSecret123' });
  assert.equal(ok.status, 200); token = ok.body.data.token;
  assert.equal(ok.body.data.admin.password_hash, undefined);
  assert.equal((await admin('GET', '/auth/me')).body.data.admin.role, 'super_admin');
});

test('lockout after repeated failures', async () => {
  await admin('POST', '/admins', { email: 'lock@test.dev', name: 'Lock', password: 'LockPass12345', role: 'moderator' });
  for (let i = 0; i < 5; i++) await call('POST', '/api/admin/auth/login', { email: 'lock@test.dev', password: 'nope' });
  const r = await call('POST', '/api/admin/auth/login', { email: 'lock@test.dev', password: 'LockPass12345' });
  assert.equal(r.status, 401); assert.match(r.body.message, /locked/i);
});

test('mobile: user sync, property create (JSON urls + multipart field images[0]), list, update, ownership', async () => {
  assert.equal((await dealer('PUT', '/users/me', { role: 'dealer', phone: '+923001234567' })).body.data.role, 'dealer');
  assert.equal((await dealer('PUT', '/users/me', { role: 'hacker' })).status, 422);

  const bad = await dealer('POST', '/properties', { title: 'x', image_urls: ['https://evil.com/a.jpg'] });
  assert.equal(bad.status, 422); assert.ok(bad.body.errors.images);

  const ok = await dealer('POST', '/properties', { title: 'Nice House', city: 'Lahore', price: '5,000,000', bedrooms: 3, property_type: 'house', image_urls: [IMG] });
  assert.equal(ok.status, 201); assert.deepEqual(ok.body.data.images, [IMG]); assert.equal(ok.body.data.price, 5000000);

  // multipart with images[0] – what the Flutter app sends (needs Cloudinary, so expect upload attempt, not a multer rejection)
  const fd = new FormData(); fd.append('title', 'MP'); fd.append('images[0]', new Blob([Buffer.from('x')], { type: 'image/png' }), 'a.png');
  const mp = await fetch(base + '/api/properties', { method: 'POST', headers: { authorization: 'Bearer uid-dealer1' }, body: fd });
  assert.notEqual((await mp.json()).errors?.images?.[0], 'Unexpected field');

  const pub = await call('GET', '/api/properties?city=Lahore&q=nice');
  assert.equal(pub.body.data.total, 1);
  assert.equal((await dealer('PATCH', `/dealer/properties/${ok.body.data.id}`, { price: -5 })).status, 422);
  assert.equal((await dealer('PATCH', `/dealer/properties/${ok.body.data.id}`, { price: 6000000, approval: 'rejected' })).body.data.approval, 'approved');
  assert.equal((await dealer('PATCH', `/dealer/properties/${ok.body.data.id}`, { price: 1 }, 'uid-other')).status, 403);
  assert.equal((await call('GET', '/api/dealer/properties')).status, 401);
});

test('admin properties: approve/reject/hide/feature/list/update/create/delete', async () => {
  const list = await admin('GET', '/properties?q=nice');
  const id = list.body.data.data[0].id;
  assert.equal((await admin('POST', `/properties/${id}/reject`, { reason: 'bad photos' })).body.data.approval, 'rejected');
  assert.equal((await call('GET', `/api/properties/${id}`)).status, 404);
  assert.equal((await admin('POST', `/properties/${id}/approve`)).body.data.approval, 'approved');
  assert.equal((await admin('POST', `/properties/${id}/feature`)).body.data.is_featured, true);
  assert.equal((await admin('POST', `/properties/${id}/active`, { value: false })).body.data.is_active, false);
  assert.equal((await call('GET', '/api/properties')).body.data.total, 0);
  assert.equal((await admin('PATCH', `/properties/${id}`, { title: 'Renamed', approval: 'bogus' })).status, 422);
  assert.equal((await admin('PATCH', `/properties/${id}`, { title: 'Renamed', is_active: true })).body.data.title, 'Renamed');
  const c = await admin('POST', '/properties', { title: 'Admin Made', dealer_firebase_uid: 'uid-dealer1', image_urls: [IMG], price: 100 });
  assert.equal(c.status, 201);
  assert.equal((await admin('DELETE', `/properties/${c.body.data.id}`)).body.success, true);
  assert.equal((await admin('GET', `/properties/${c.body.data.id}`)).status, 404);
});

test('approval setting makes new listings pending', async () => {
  assert.equal((await admin('PUT', '/settings', { require_property_approval: true })).status, 200);
  const p = await dealer('POST', '/properties', { title: 'Pending one', image_urls: [IMG] });
  assert.equal(p.body.data.approval, 'pending');
  assert.equal((await call('GET', `/api/properties/${p.body.data.id}`)).status, 404);
  await admin('PUT', '/settings', { require_property_approval: false });
  assert.equal((await admin('PUT', '/settings', { evil: 'x' })).status, 422);
});

test('admin users: list/search/update/block/unblock/delete + blocked user rejected on mobile API', async () => {
  const l = await admin('GET', '/users?q=dealer1');
  const u = l.body.data.data[0]; assert.equal(u.property_count >= 1, true);
  assert.equal((await admin('PATCH', `/users/${u.id}`, { name: 'Dealer One' })).body.data.name, 'Dealer One');
  assert.equal((await admin('POST', `/users/${u.id}/block`, { reason: 'spam' })).body.data.status, 'blocked');
  assert.equal((await dealer('GET', '/users/me')).status, 403);
  assert.equal((await admin('POST', `/users/${u.id}/unblock`)).body.data.status, 'active');
  assert.equal((await dealer('GET', '/users/me')).status, 200);
  assert.equal((await admin('GET', '/users/99999')).status, 404);
  const other = await dealer('GET', '/users/me', null, 'uid-todelete');
  assert.equal((await admin('DELETE', `/users/${other.body.data.id}`)).body.success, true);
});

test('notifications broadcast + history; chat push', async () => {
  await dealer('POST', '/notifications/register-token', { fcm_token: 'tok-1' });
  assert.equal((await admin('POST', '/notifications', { title: '', body: 'x' })).status, 422);
  const r = await admin('POST', '/notifications', { title: 'Hello', body: 'World', audience: 'dealer' });
  assert.equal(r.body.data.sent, 1);
  assert.equal((await admin('GET', '/notifications')).body.data.total, 1);
  assert.equal((await dealer('POST', '/notifications/send-chat', { recipient_fcm_token: 't', sender_name: 'A', message: 'hi', conversation_id: 'c' })).status, 200);
});

test('dashboard, analytics, reports, CSV export (formula-safe), logs', async () => {
  const d = await admin('GET', '/dashboard');
  assert.ok(d.body.data.users.total >= 1 && d.body.data.properties.total >= 1);
  assert.equal((await admin('GET', '/analytics?days=14')).body.data.signups.length, 14);
  assert.ok((await admin('GET', '/reports/properties?group=city')).body.data.rows.length >= 1);
  await admin('PATCH', '/properties/1', { title: '=HYPERLINK("x")' });
  const csv = await admin('GET', '/reports/export/properties');
  assert.match(csv.headers.get('content-type'), /csv/); assert.match(csv.body, /'=HYPERLINK/);
  const logs = await admin('GET', '/logs?action=approved_property');
  assert.ok(logs.body.data.total >= 1);
});

test('RBAC: moderator limited; admin cannot manage admins; last super admin protected; password change invalidates token', async () => {
  const mk = async (role) => {
    await admin('POST', '/admins', { email: `${role}@test.dev`, name: role, password: 'Passw0rd12345', role });
    return (await call('POST', '/api/admin/auth/login', { email: `${role}@test.dev`, password: 'Passw0rd12345' })).body.data.token;
  };
  const mod = await mk('moderator'); const adm = await mk('admin');
  const as = (t, m, p, b) => call(m, `/api/admin${p}`, b, { authorization: `Bearer ${t}` });
  assert.equal((await as(mod, 'GET', '/users')).status, 200);
  assert.equal((await as(mod, 'DELETE', '/users/1')).status, 403);
  assert.equal((await as(mod, 'POST', '/notifications', { title: 'a', body: 'b' })).status, 403);
  assert.equal((await as(adm, 'GET', '/admins')).status, 403);
  assert.equal((await as(adm, 'PUT', '/settings', { app_name: 'x' })).status, 403);
  assert.equal((await as(adm, 'GET', '/settings')).status, 200);

  const me = (await admin('GET', '/auth/me')).body.data.admin;
  assert.equal((await admin('DELETE', `/admins/${me.id}`)).status, 422);
  assert.equal((await admin('PATCH', `/admins/${me.id}`, { role: 'admin' })).status, 422);

  assert.equal((await admin('PUT', '/auth/password', { current_password: 'bad', new_password: 'NewPassw0rd123' })).status, 422);
  assert.equal((await admin('PUT', '/auth/password', { current_password: 'SuperSecret123', new_password: 'short' })).status, 422);
  const old = token;
  const pw = await admin('PUT', '/auth/password', { current_password: 'SuperSecret123', new_password: 'NewPassw0rd123' });
  token = pw.body.data.token;
  assert.equal((await call('GET', '/api/admin/auth/me', null, { authorization: `Bearer ${old}` })).status, 401);
  assert.equal((await admin('GET', '/auth/me')).status, 200);
  await admin('POST', '/auth/logout');
  assert.equal((await admin('GET', '/auth/me')).status, 401);
});

test('CORS allow-list and maintenance mode', async () => {
  const ok = await fetch(base + '/api/health', { headers: { origin: 'https://admin.test' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://admin.test');
  const bad = await fetch(base + '/api/health', { headers: { origin: 'https://evil.test' } });
  assert.equal(bad.headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(base + '/api/properties', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } })).status, 403);
  token = (await call('POST', '/api/admin/auth/login', { email: 'root@test.dev', password: 'NewPassw0rd123' })).body.data.token;
  await admin('PUT', '/settings', { maintenance_mode: true });
  assert.equal((await call('GET', '/api/properties')).status, 503);
  assert.equal((await call('GET', '/api/settings')).body.data.maintenance_mode, true);
  assert.equal((await admin('GET', '/dashboard')).status, 200);
  await admin('PUT', '/settings', { maintenance_mode: false });
  assert.equal((await call('GET', '/api/properties')).status, 200);
});
