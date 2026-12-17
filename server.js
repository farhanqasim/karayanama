// Root entry point for your own hosting: `node server.js` (PM2, Docker, cPanel "Setup Node.js App").
require('./src/server').start().catch((err) => { console.error('Failed to start:', err); process.exit(1); });
