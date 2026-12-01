'use strict';

const SessionService = require('../services/sessionService');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function createHttpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.statusCode = status;
  error.code = code;
  return error;
}

async function resolveRequestSession(req, res) {
  if (typeof SessionService.resolveRequestSession === 'function') {
    return SessionService.resolveRequestSession(req, res);
  }

  if (typeof SessionService.getOrCreateSession === 'function') {
    return SessionService.getOrCreateSession(req, res);
  }

  if (typeof SessionService.ensureSession === 'function') {
    return SessionService.ensureSession(req, res);
  }

  if (typeof SessionService.loadSession === 'function') {
    return SessionService.loadSession(req, res);
  }

  throw createHttpError(
    500,
    'SESSION_SERVICE_UNAVAILABLE',
    'Session service is not configured correctly.'
  );
}

function getAccountEmail(session) {
  if (!session || typeof session !== 'object') {
    return null;
  }

  const value =
    session.accountEmail ||
    session.account_email ||
    session.email ||
    session.EMAILADDRESS ||
    session.user?.email ||
    null;

  return typeof value === 'string' && value.trim()
    ? value.trim().toLowerCase()
    : null;
}

function getSessionId(session) {
  if (!session || typeof session !== 'object') {
    return null;
  }

  return (
    session.id ||
    session.sessionId ||
    session.session_id ||
    session.uuid ||
    session.UUID ||
    null
  );
}

function attachIdentity(req, resolved) {
  const session =
    resolved && typeof resolved === 'object' && resolved.session
      ? resolved.session
      : resolved;

  if (!session || typeof session !== 'object') {
    throw createHttpError(
      401,
      'SESSION_REQUIRED',
      'A valid browser session is required.'
    );
  }

  const accountEmail = getAccountEmail(session);
  const resolvedUser =
    resolved && typeof resolved === 'object' ? resolved.user : null;

  req.session = session;
  req.user = accountEmail
    ? resolvedUser || session.user || { email: accountEmail }
    : null;
  req.identity = accountEmail
    ? {
        type: 'account',
        authenticated: true,
        email: accountEmail,
        sessionId: getSessionId(session)
      }
    : {
        type: 'guest',
        authenticated: false,
        email: null,
        sessionId: getSessionId(session)
      };
}

async function ensureLoadedSession(req, res) {
  if (req.session && req.identity) {
    return;
  }

  const resolved = await resolveRequestSession(req, res);
  attachIdentity(req, resolved);
}

async function clearRequestSession(req, res) {
  if (typeof SessionService.clearSessionCookie === 'function') {
    await SessionService.clearSessionCookie(res);
  } else {
    res.clearCookie('cv_session', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/'
    });
  }

  if (req.cookies) {
    delete req.cookies.cv_session;
  }

  if (req.signedCookies) {
    delete req.signedCookies.cv_session;
  }

  delete req.session;
  delete req.user;
  delete req.identity;
}

async function loadOptionalSession(req, res, next) {
  try {
    await ensureLoadedSession(req, res);
    next();
  } catch (error) {
    const status = error && (error.statusCode || error.status);

    if (status !== 401) {
      next(error);
      return;
    }

    try {
      await clearRequestSession(req, res);
      next();
    } catch (clearError) {
      next(clearError);
    }
  }
}

async function loadSession(req, res, next) {
  try {
    await ensureLoadedSession(req, res);
    next();
  } catch (error) {
    next(error);
  }
}

function requireAuthenticated(req, res, next) {
  if (!req.session || !req.identity) {
    next(
      createHttpError(
        401,
        'SESSION_REQUIRED',
        'A valid browser session is required.'
      )
    );
    return;
  }

  if (!req.identity.authenticated || !req.identity.email) {
    next(
      createHttpError(
        401,
        'AUTHENTICATION_REQUIRED',
        'Sign in to continue.'
      )
    );
    return;
  }

  next();
}

async function verifyCsrf(session, suppliedToken) {
  if (typeof SessionService.verifyCsrfToken === 'function') {
    return SessionService.verifyCsrfToken(session, suppliedToken);
  }

  if (typeof SessionService.verifyCsrf === 'function') {
    return SessionService.verifyCsrf(session, suppliedToken);
  }

  throw createHttpError(
    500,
    'SESSION_SERVICE_UNAVAILABLE',
    'CSRF verification is not configured correctly.'
  );
}

async function requireCsrf(req, res, next) {
  try {
    if (SAFE_METHODS.has(String(req.method || '').toUpperCase())) {
      next();
      return;
    }

    await ensureLoadedSession(req, res);

    const suppliedToken = req.get('x-csrf-token');

    if (!suppliedToken || typeof suppliedToken !== 'string') {
      throw createHttpError(
        403,
        'CSRF_TOKEN_REQUIRED',
        'A valid CSRF token is required.'
      );
    }

    const valid = await verifyCsrf(req.session, suppliedToken);

    if (!valid) {
      throw createHttpError(
        403,
        'CSRF_TOKEN_INVALID',
        'The CSRF token is invalid or has expired.'
      );
    }

    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  loadOptionalSession,
  loadSession,
  requireAuthenticated,
  requireCsrf
};