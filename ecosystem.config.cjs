// Configuración de pm2. El login lo hace Authelia delante de nginx; aquí no hay secretos.
module.exports = {
  apps: [
    {
      name: 'zouba',
      script: './server.js',
      cwd: __dirname,
      node_args: '--no-warnings',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        PORT: '3020',
        HOST: '127.0.0.1',
        APP_USERS: 'xavi,judit',
        DB_PATH: '/var/lib/zouba/zouba.db',
        MEDIA_DIR: '/var/lib/zouba/media',
      },
    },
  ],
};
