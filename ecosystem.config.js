module.exports = {
  apps: [
    {
      name: 'backend-cvwriter',
      cwd: '/home/arx-app/backends/cvwriter',
      script: 'server/index.js',
      env: {
        NODE_ENV: 'production',
        PORT: 4120
      }
    }
  ]
};
