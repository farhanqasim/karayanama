# Architecture – how to change things

## Layers (a request flows top to bottom)
```
routes/        URL -> controller (+ auth/permission middleware)
controllers/   read the request, call a service/repository, send the response. No SQL.
services/      business rules (validation, approval flow, login lock-out, settings cache)
repositories/  ALL SQL, one file per table
db/            database adapter + schema (libsql = SQLite/Turso, mysql = MySQL/MariaDB)
providers/     external services: firebase (auth, chat, FCM), media (Cloudinary), push (FCM)
config/        the ONLY place that reads environment variables
middleware/    cors, firebaseAuth (mobile), adminAuth + permissions (admin), maintenance, errors
```
Entry points (no logic inside): `api/index.js` (Vercel) · `server.js` -> `src/server.js` (own hosting) · `src/app.js` builds the Express app.

## Recipes

**Add an API endpoint**
1. SQL needed? add a function to `src/repositories/<table>.repo.js`.
2. Add a handler to a file in `src/controllers/mobile/` or `src/controllers/admin/`.
3. Register it in `src/routes/mobile.routes.js` or `admin.routes.js` (admin routes need `need('permission')`).
4. Add a test in `test/api.test.js`.

**Add a column to a table**
Append `['table', 'column', definition]` to `COLUMNS` in `src/db/schema.js` (use `t.str()`, `t.int`, `t.bool`, `t.text`… so it works on SQLite and MySQL). Existing databases get it on the next start. If it is writable, add it to `COLUMNS` in the repository (and to `DEALER_UPDATABLE` / `ADMIN_UPDATABLE` in `property.service.js` for properties).

**Add a table**
Add a `CREATE TABLE` string to `TABLES` in `schema.js`, create `src/repositories/<name>.repo.js`, and add the table name to `scripts/_tables.js` so backup/restore includes it.

**Add an admin setting**
Add it to `DEFAULT_SETTINGS` (`schema.js`) and the zod schema in `controllers/admin/settings.controller.js`; read it anywhere with `settings.get('name')`.

**Change roles / permissions**
Edit `src/utils/permissions.js`. Protect a route with `need('your.permission')`.

**Change the admin login rules**
`ADMIN_MAX_FAILED_LOGINS`, `ADMIN_LOCK_MINUTES`, `ADMIN_JWT_EXPIRES_IN` (env) or `services/adminAuth.service.js`.

**Switch database**
Set `DB_DRIVER=mysql` + `MYSQL_*` (or `libsql` + `TURSO_*`/`DB_PATH`). Tables are created automatically.
Move existing data: `npm run backup` (old env) -> `npm run restore -- file.json` (new env).
SQL that differs between engines lives ONLY in `src/db/adapters/*.js` (`dialect`). To add PostgreSQL, add an adapter file with the same exports and register it in `src/db/index.js`.

**Change the media storage (e.g. S3 / local disk)**
Re-implement the functions exported by `src/providers/media.js`. Nothing else imports Cloudinary.
Note: the Flutter apps currently upload directly using `POST /api/uploads/signature` (Cloudinary-specific); another storage service needs its own signed-upload response or the multipart path.

**Change push notifications / Firebase**
`src/providers/push.js` and `src/providers/firebase.js`.

## Testing on both databases
```bash
npm test                                            # SQLite
DB_DRIVER=mysql MYSQL_HOST=127.0.0.1 MYSQL_USER=... MYSQL_PASSWORD=... MYSQL_DATABASE=test_db npm test
```
(The MySQL run DROPS the app's tables first – use an empty test database.)

## Conventions
- Controllers never contain SQL; repositories never touch `req`/`res`.
- Only `src/config/index.js` reads `process.env`.
- Responses: `{ success: true, data }` or `{ success: false, message, errors? }`; lists use the Laravel-style paginator the app already expects.
