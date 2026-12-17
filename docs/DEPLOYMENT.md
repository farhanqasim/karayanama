# Deployment

The same code runs everywhere. Pick a target; only the environment variables change.

## A. Vercel (now)
```bash
npm i -g vercel
turso auth login && turso db create karayanama
turso db show karayanama --url          # TURSO_DATABASE_URL
turso db tokens create karayanama       # TURSO_AUTH_TOKEN

cd karayanama-api
vercel login && vercel link
vercel env add TURSO_DATABASE_URL production
vercel env add TURSO_AUTH_TOKEN production
vercel env add FIREBASE_SERVICE_ACCOUNT_JSON production
vercel env add CLOUDINARY_CLOUD_NAME production
vercel env add CLOUDINARY_API_KEY production
vercel env add CLOUDINARY_API_SECRET production
vercel env add ADMIN_JWT_SECRET production
vercel env add ADMIN_SEED_EMAIL production
vercel env add ADMIN_SEED_PASSWORD production
vercel env add CORS_ORIGINS production
vercel --prod
```
`DB_DRIVER` defaults to `libsql`, so it needs no variable. Verify:
```bash
curl https://YOUR-API.vercel.app/api/health          # {"success":true}
curl https://YOUR-API.vercel.app/api/health/ready    # {"success":true,"database":"libsql"}
```
Vercel limits: request body 4.5 MB (the apps upload media directly to Cloudinary, so this is fine), no persistent disk (hence Turso).

## B. Your own server (VPS / dedicated), Node + PM2 + nginx
```bash
# server: Node 20+, nginx, a database (MySQL or just a SQLite file)
git clone <repo> /srv/karayanama-api && cd /srv/karayanama-api
npm install --omit=dev
cp .env.example .env && nano .env      # set DB_DRIVER, secrets, CORS_ORIGINS, TRUST_PROXY=1
npm run migrate                        # optional, the server also does it at start
npm i -g pm2
pm2 start ecosystem.config.js && pm2 save && pm2 startup
```
nginx + HTTPS: copy `deploy/nginx.conf.example`, set your domain, then `sudo certbot --nginx -d api.example.com`.
In production the server refuses to start when required settings are missing (it prints which).

### MySQL setup (own hosting)
```sql
CREATE DATABASE karayanama CHARACTER SET utf8mb4;
CREATE USER 'karayanama'@'localhost' IDENTIFIED BY 'a-strong-password';
GRANT ALL ON karayanama.* TO 'karayanama'@'localhost';
```
`.env`: `DB_DRIVER=mysql`, `MYSQL_HOST=localhost`, `MYSQL_USER=karayanama`, `MYSQL_PASSWORD=...`, `MYSQL_DATABASE=karayanama`. Tables are created automatically.

## C. Docker
```bash
cp .env.example .env     # add MYSQL_PASSWORD and MYSQL_ROOT_PASSWORD plus the other secrets
docker compose up -d --build
docker compose logs -f api
```
The compose file starts the API and MySQL. Put nginx/Caddy in front for HTTPS.

## D. cPanel "Setup Node.js App" (shared hosting)
Application root = this folder · Startup file = `server.js` · Node 20 · add the variables from `.env.example` in the cPanel UI (use `DB_DRIVER=mysql` with the MySQL database/user you create in cPanel) · "Run NPM Install" · Restart. Passenger supplies `PORT` automatically.

## Moving from Vercel to your own hosting
1. Back up the live data: put the Turso variables (`DB_DRIVER=libsql`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`) in a local `.env` and run `npm run backup -- live.json`.
2. Set up the new server (B, C or D) with its own `.env` (MySQL or SQLite).
3. `npm run restore -- live.json` on the new server (safe to repeat).
4. Test: `curl https://api.newdomain.com/api/health/ready`.
5. Change the server URL: **admin app** -> login screen "Server" button (no rebuild); **mobile app** -> `API_BASE_URL` (`--dart-define`) and release an update. Add the new admin web URL to `CORS_ORIGINS`.
6. Keep Vercel running until most users have updated, then remove it.
Tip: put the API behind your own domain (api.yourdomain.com) from the start. Then moving servers is only a DNS change and the apps never need an update.

## Environment variables
See `.env.example` (every variable is documented there). Required: database settings, `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_CREDENTIALS`), the three `CLOUDINARY_*`, `ADMIN_JWT_SECRET`, `CORS_ORIGINS`.
