const bcrypt = require('bcrypt');
const crypto = require('crypto');
const pool = require('../config/db');
const SessionService = require('../services/sessionService');
const CvService = require('../services/cvService');

const BCRYPT_ROUNDS = 12;
const MAX_EMAIL_LENGTH = 200;
const MAX_FULL_NAME_LENGTH = 200;
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_BYTES = 72;
const DEFAULT_TENANT = 'gridironjobs.com';

function createHttpError(status, code, message, details) {
  const error = new Error(message);
  error.status = status;
  error.statusCode = status;
  error.code = code;
  if (details) {
    error.details = details;
  }
  return error;
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().toLowerCase();
}

function validateEmail(value) {
  const email = normalizeEmail(value);

  if (!email) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Email address is required.', {
      email: 'Enter your email address.'
    });
  }

  if (email.length > MAX_EMAIL_LENGTH) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Email address is too long.', {
      email: `Email addresses must be ${MAX_EMAIL_LENGTH} characters or fewer.`
    });
  }

  const atIndex = email.indexOf('@');
  const lastAtIndex = email.lastIndexOf('@');
  const localPart = atIndex > 0 ? email.slice(0, atIndex) : '';
  const domain = atIndex > 0 ? email.slice(atIndex + 1) : '';

  if (
    atIndex <= 0 ||
    atIndex !== lastAtIndex ||
    !domain ||
    localPart.length > 64 ||
    domain.length > 253 ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..') ||
    !domain.includes('.') ||
    /\s/.test(email) ||
    !/^[^\s@]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)
  ) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Enter a valid email address.', {
      email: 'Enter a valid email address.'
    });
  }

  return email;
}

function validatePassword(value, options = {}) {
  const { enforceStrength = true } = options;

  if (typeof value !== 'string' || value.length === 0) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Password is required.', {
      password: 'Enter your password.'
    });
  }

  if (Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Password is too long.', {
      password: `Passwords must be no more than ${MAX_PASSWORD_BYTES} UTF-8 bytes.`
    });
  }

  if (!enforceStrength) {
    return value;
  }

  const problems = [];

  if (value.length < MIN_PASSWORD_LENGTH) {
    problems.push(`at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (!/[a-z]/.test(value)) {
    problems.push('a lowercase letter');
  }
  if (!/[A-Z]/.test(value)) {
    problems.push('an uppercase letter');
  }
  if (!/[0-9]/.test(value)) {
    problems.push('a number');
  }
  if (!/[^A-Za-z0-9]/.test(value)) {
    problems.push('a symbol');
  }

  if (problems.length > 0) {
    throw createHttpError(
      400,
      'VALIDATION_ERROR',
      'Choose a stronger password.',
      {
        password: `Use ${problems.join(', ')}.`
      }
    );
  }

  return value;
}

function normalizeFullName(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(/\s+/g, ' ').trim();
}

function validateFullName(value) {
  const fullName = normalizeFullName(value);

  if (!fullName) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Full name is required.', {
      fullName: 'Enter your full name.'
    });
  }

  if (fullName.length > MAX_FULL_NAME_LENGTH) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'Full name is too long.', {
      fullName: `Full names must be ${MAX_FULL_NAME_LENGTH} characters or fewer.`
    });
  }

  return fullName;
}

function accountValue(account, ...keys) {
  for (const key of keys) {
    if (account && account[key] !== undefined && account[key] !== null) {
      return account[key];
    }
  }
  return null;
}

function safeUser(account) {
  if (!account) {
    return null;
  }

  return {
    email: String(accountValue(account, 'EMAILADDRESS', 'email', 'accountEmail') || ''),
    fullName: String(accountValue(account, 'FULLNAME', 'fullName') || ''),
    role: String(accountValue(account, 'ROLE', 'role') || ''),
    country: String(accountValue(account, 'COUNTRY', 'country') || ''),
    currency: String(accountValue(account, 'CURRENCY', 'currency') || '')
  };
}

function sessionAccountEmail(session) {
  const value = accountValue(
    session,
    'accountEmail',
    'account_email',
    'email',
    'EMAILADDRESS'
  );

  return value ? normalizeEmail(String(value)) : '';
}

function sessionIdentifier(session) {
  return accountValue(
    session,
    'id',
    'sessionId',
    'session_id',
    'ID'
  );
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

async function rotateAuthenticatedSession(req, res, email) {
  if (typeof SessionService.rotateSession === 'function') {
    return SessionService.rotateSession(req, res, {
      accountEmail: email
    });
  }

  if (typeof SessionService.authenticateSession === 'function') {
    return SessionService.authenticateSession(req, res, email);
  }

  if (typeof SessionService.attachAccount === 'function') {
    return SessionService.attachAccount(req, res, email);
  }

  throw new Error('Session service does not provide an authentication rotation method.');
}

async function endSession(req, res) {
  if (typeof SessionService.destroySession === 'function') {
    return SessionService.destroySession(req, res);
  }

  if (typeof SessionService.logoutSession === 'function') {
    return SessionService.logoutSession(req, res);
  }

  if (typeof SessionService.deleteSession === 'function') {
    return SessionService.deleteSession(req, res);
  }

  throw new Error('Session service does not provide a logout method.');
}

async function claimGuestCvs(guestSessionId, email, connection) {
  if (!guestSessionId) {
    return 0;
  }

  if (typeof CvService.claimGuestDocuments === 'function') {
    return CvService.claimGuestDocuments(guestSessionId, email, connection);
  }

  if (typeof CvService.claimGuestDrafts === 'function') {
    return CvService.claimGuestDrafts(guestSessionId, email, connection);
  }

  if (typeof CvService.claimDocumentsForAccount === 'function') {
    return CvService.claimDocumentsForAccount(guestSessionId, email, connection);
  }

  throw new Error('CV service does not provide a guest draft claiming method.');
}

async function findAccountByEmail(email, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT EMAILADDRESS, PASSWORD_HASH, FULLNAME, ROLE, COUNTRY, CURRENCY
       FROM paygizmologins
      WHERE EMAILADDRESS = ?
      LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

function isDuplicateEntry(error) {
  return Boolean(
    error &&
      (error.code === 'ER_DUP_ENTRY' ||
        error.errno === 1062 ||
        error.sqlState === '23000')
  );
}

async function session(req, res, next) {
  try {
    const result = await ensureSession(req, res);
    const currentSession = unwrapSession(result, req);
    const email = sessionAccountEmail(currentSession);
    let user = null;

    if (email) {
      user = safeUser(await findAccountByEmail(email));

      if (!user) {
        await endSession(req, res);
        const guestResult = await ensureSession(req, res);
        const guestSession = unwrapSession(guestResult, req);

        return res.status(200).json({
          authenticated: false,
          user: null,
          csrfToken: csrfFromResult(guestResult, guestSession)
        });
      }
    }

    return res.status(200).json({
      authenticated: Boolean(user),
      user,
      csrfToken: csrfFromResult(result, currentSession)
    });
  } catch (error) {
    return next(error);
  }
}

async function signup(req, res, next) {
  let connection;

  try {
    const email = validateEmail(req.body && req.body.email);
    const password = validatePassword(req.body && req.body.password);
    const fullName = validateFullName(
      req.body && (req.body.fullName || req.body.name)
    );

    const initialResult = await ensureSession(req, res);
    const guestSession = unwrapSession(initialResult, req);
    const guestSessionId = sessionIdentifier(guestSession);
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const now = new Date();
    const uuid = crypto.randomUUID();

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingRows] = await connection.execute(
      'SELECT EMAILADDRESS FROM paygizmologins WHERE EMAILADDRESS = ? LIMIT 1 FOR UPDATE',
      [email]
    );

    if (existingRows.length > 0) {
      throw createHttpError(
        409,
        'ACCOUNT_EXISTS',
        'An account already exists for this email address.'
      );
    }

    await connection.execute(
      `INSERT INTO paygizmologins
        (EMAILADDRESS, PASSWORD_HASH, TENANT, FULLNAME, LOGINSOURCE, DATECREATED, LASTLOGIN, UUID)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        email,
        passwordHash,
        DEFAULT_TENANT,
        fullName,
        'cvwriter',
        now.toISOString(),
        now.toISOString(),
        uuid
      ]
    );

    const claimedCount = await claimGuestCvs(
      guestSessionId,
      email,
      connection
    );

    await connection.commit();
    connection.release();
    connection = null;

    const rotatedResult = await rotateAuthenticatedSession(req, res, email);
    const authenticatedSession = unwrapSession(rotatedResult, req);

    return res.status(201).json({
      authenticated: true,
      user: {
        email,
        fullName,
        role: '',
        country: '',
        currency: ''
      },
      csrfToken: csrfFromResult(rotatedResult, authenticatedSession),
      claimedDocuments: Number(claimedCount) || 0
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } finally {
        connection.release();
      }
    }

    if (isDuplicateEntry(error)) {
      return next(
        createHttpError(
          409,
          'ACCOUNT_EXISTS',
          'An account already exists for this email address.'
        )
      );
    }

    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const email = validateEmail(req.body && req.body.email);
    const password = validatePassword(req.body && req.body.password, {
      enforceStrength: false
    });

    const initialResult = await ensureSession(req, res);
    const guestSession = unwrapSession(initialResult, req);
    const guestSessionId = sessionIdentifier(guestSession);
    const account = await findAccountByEmail(email);
    const storedHash = accountValue(account, 'PASSWORD_HASH', 'passwordHash');
    let passwordMatches = false;

    if (typeof storedHash === 'string' && storedHash.length > 0) {
      try {
        passwordMatches = await bcrypt.compare(password, storedHash);
      } catch (_) {
        passwordMatches = false;
      }
    } else {
      const dummyHash = await bcrypt.hash(
        'Invalid-password-comparison-only!',
        BCRYPT_ROUNDS
      );
      await bcrypt.compare(password, dummyHash);
    }

    if (!account || !passwordMatches) {
      throw createHttpError(
        401,
        'INVALID_CREDENTIALS',
        'The email address or password is incorrect.'
      );
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        'UPDATE paygizmologins SET LASTLOGIN = ? WHERE EMAILADDRESS = ?',
        [new Date().toISOString(), email]
      );

      const claimedCount = await claimGuestCvs(
        guestSessionId,
        email,
        connection
      );

      await connection.commit();

      const rotatedResult = await rotateAuthenticatedSession(req, res, email);
      const authenticatedSession = unwrapSession(rotatedResult, req);

      return res.status(200).json({
        authenticated: true,
        user: safeUser(account),
        csrfToken: csrfFromResult(rotatedResult, authenticatedSession),
        claimedDocuments: Number(claimedCount) || 0
      });
    } catch (error) {
      try {
        await connection.rollback();
      } catch (_) {
        // Preserve the original error.
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    await endSession(req, res);

    req.session = null;
    const guestResult = await ensureSession(req, res);
    const guestSession = unwrapSession(guestResult, req);

    return res.status(200).json({
      authenticated: false,
      user: null,
      csrfToken: csrfFromResult(guestResult, guestSession)
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  session,
  getSession: session,
  bootstrap: session,
  signup,
  login,
  logout
};