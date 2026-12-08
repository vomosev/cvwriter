const { pool } = require('../config/db');
const SessionService = require('../services/sessionService');

function accountValue(value, ...keys) {
  for (const key of keys) {
    if (value && value[key] !== undefined && value[key] !== null) {
      return value[key];
    }
  }
  return null;
}

function sessionCsrfToken(session) {
  return accountValue(
    session,
    'csrfToken',
    'csrf_token',
    'rawCsrfToken',
    'raw_csrf_token'
  );
}

function unwrapSession(result, request) {
  if (result && result.session) {
    return result.session;
  }

  if (result && (result.id || result.sessionId || result.session_id)) {
    return result;
  }

  return request.session || null;
}

function csrfFromResult(result, session) {
  return (
    accountValue(result, 'csrfToken', 'csrf_token', 'rawCsrfToken') ||
    sessionCsrfToken(session) ||
    null
  );
}

async function ensureSession(req, res) {
  if (typeof SessionService.ensureSession === 'function') {
    return SessionService.ensureSession(req, res);
  }

  if (typeof SessionService.getOrCreateSession === 'function') {
    return SessionService.getOrCreateSession(req, res);
  }

  if (req.session) {
    return req.session;
  }

  if (typeof SessionService.createGuestSession === 'function') {
    return SessionService.createGuestSession(req, res);
  }

  throw new Error('Session service does not provide a session bootstrap method.');
}

async function session(req, res, next) {
  try {
    const result = await ensureSession(req, res);
    const currentSession = unwrapSession(result, req);

    return res.status(200).json({
      csrfToken: csrfFromResult(result, currentSession)
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  session
};