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
    accountValue(
      result,
      'csrfToken',
      'csrf_token',
      'rawCsrfToken',
      'raw_csrf_token'
    ) ||
    sessionCsrfToken(session) ||
    null
  );
}

function safeUser(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const user = {};
  const id = accountValue(value, 'id', 'accountId', 'account_id');
  const email = accountValue(value, 'email');
  const displayName = accountValue(
    value,
    'displayName',
    'display_name',
    'name'
  );

  if (id !== null) {
    user.id = id;
  }

  if (email !== null) {
    user.email = email;
  }

  if (displayName !== null) {
    user.displayName = displayName;
  }

  return Object.keys(user).length > 0 ? user : null;
}

async function ensureSession(req, res) {
  if (typeof SessionService.getOrCreateSession === 'function') {
    return SessionService.getOrCreateSession(req, res);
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
    const user = safeUser(
      accountValue(result, 'user', 'account') ||
      accountValue(currentSession, 'user', 'account') ||
      req.user
    );
    const authenticatedValue =
      accountValue(result, 'authenticated', 'isAuthenticated') ||
      accountValue(currentSession, 'authenticated', 'isAuthenticated');
    const authenticated =
      authenticatedValue !== null
        ? Boolean(authenticatedValue)
        : Boolean(
            user ||
            accountValue(
              currentSession,
              'accountId',
              'account_id',
              'userId',
              'user_id'
            )
          );
    const csrfToken = csrfFromResult(result, currentSession);

    if (
      typeof csrfToken !== 'string' ||
      csrfToken.trim().length === 0
    ) {
      throw new Error('Session bootstrap did not provide a CSRF token.');
    }

    return res.status(200).json({
      authenticated,
      user: authenticated ? user : null,
      csrfToken
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  session
};