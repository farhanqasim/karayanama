// PM2 process file:  pm2 start ecosystem.config.js && pm2 save && pm2 startup
module.exports = {
  apps: [{
    name: 'karayanama-api',
    script: 'server.js',
    instances: 1,            // raise to 'max' for cluster mode (in-memory rate limits are then per process)
    exec_mode: 'fork',
    max_memory_restart: '400M',
    env: { NODE_ENV: 'production' }, // other settings come from .env in this folder
  }],
};
