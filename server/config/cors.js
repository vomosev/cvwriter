'use strict';

const isProduction = process.env.NODE_ENV === 'production';

const localDevelopmentOrigins = new Set([
  'http://localhost:3000',
  'http://localhost:8080',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
]);

function isAllowedArxOrigin(origin) {
  try {
    const url = new URL(origin);

    return (
      url.protocol === 'https:' &&
      url.username === '' &&
      url.password === '' &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.arx-app\.com$/i.test(
        url.hostname
      ) &&
      url.pathname === '/' &&
      url.search === '' &&
      url.hash === ''
    );
  } catch {
    return false;
  }
}

const corsOptions = {
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Accept', 'Content-Type', 'X-CSRF-Token'],
  exposedHeaders: ['Content-Disposition', 'Content-Length', 'Content-Type'],
  maxAge: 600,
  optionsSuccessStatus: 204,
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }

    if (
      isAllowedArxOrigin(origin) ||
      (!isProduction && localDevelopmentOrigins.has(origin))
    ) {
      callback(null, true);
      return;
    }

    callback(null, false);
  },
};

module.exports = corsOptions;