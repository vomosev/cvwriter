'use strict';

require('dotenv').config();

const fs = require('fs');
const http = require('http');
const https = require('https');

const app = require('./app');
const { pool, checkDatabaseConnection } = require('./config/db');

const isProduction = process.env.NODE_ENV === 'production';

function validatePort() {
  const rawPort = process.env.PORT;
  const port = Number(rawPort);

  if (!rawPort || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  process.env.PORT = String(port);
}

function tlsIsEnabled() {
  const value = String(process.env.SSL_ENABLED || '').trim().toLowerCase();

  if (!value) {
    return false;
  }

  if (value === 'true' || value === '1') {
    return true;
  }

  if (value === 'false' || value === '0') {
    return false;
  }

  throw new Error('SSL_ENABLED must be true, false, 1, or 0.');
}

function readTlsOptions() {
  const certPath = process.env.SSL_CERT_PATH;
  const keyPath = process.env.SSL_KEY_PATH;
  const caPath = process.env.SSL_CA_PATH;

  if (!certPath || !keyPath) {
    throw new Error(
      'SSL_CERT_PATH and SSL_KEY_PATH are required when SSL_ENABLED is true.'
    );
  }

  const options = {
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath)
  };

  if (caPath) {
    options.ca = fs.readFileSync(caPath);
  }

  return options;
}

async function verifyDatabaseIfConfigured() {
  const requiredVariables = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  const configuredVariables = requiredVariables.filter(
    (name) => Boolean(process.env[name])
  );

  if (configuredVariables.length === 0) {
    console.warn(
      'Database connection check skipped; no database configuration was provided.'
    );
    return;
  }

  if (configuredVariables.length < requiredVariables.length) {
    const missingVariables = requiredVariables.filter(
      (name) => !process.env[name]
    );
    throw new Error(
      `Incomplete database configuration; missing: ${missingVariables.join(', ')}.`
    );
  }

  await checkDatabaseConnection();
  console.log('Database connection verified.');
}

async function start() {
  validatePort();

  const sslEnabled = tlsIsEnabled();

  if (isProduction && !sslEnabled) {
    throw new Error(
      'SSL_ENABLED must be true in production; HTTP fallback is only available for local development.'
    );
  }

  await verifyDatabaseIfConfigured();

  const server = sslEnabled
    ? https.createServer(readTlsOptions(), app)
    : http.createServer(app);

  server.on('error', (error) => {
    console.error('Server error:', error);
    process.exitCode = 1;
  });

  server.on('listening', () => {
    const protocol = sslEnabled ? 'https' : 'http';
    console.log(
      `CV Writer API listening on ${protocol}://0.0.0.0:${process.env.PORT}`
    );
  });

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`${signal} received; shutting down.`);

    const forceExitTimer = setTimeout(() => {
      console.error('Graceful shutdown timed out.');
      process.exit(1);
    }, 10000);

    forceExitTimer.unref();

    server.close(async (serverError) => {
      try {
        await pool.end();
      } catch (databaseError) {
        console.error('Failed to close the database pool:', databaseError);
      }

      if (serverError) {
        console.error('Failed to close the server:', serverError);
        process.exit(1);
      }

      process.exit(0);
    });
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  server.listen(process.env.PORT, '0.0.0.0');
}

start().catch(async (error) => {
  console.error('Unable to start CV Writer API:', error);

  try {
    await pool.end();
  } catch {
    // The pool may not have been initialized successfully.
  }

  process.exitCode = 1;
});
