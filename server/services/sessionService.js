'use strict';

const crypto = require('crypto');
const { pool } = require('../config/db');

const COOKIE_NAME = 'cv_session';
const TOKEN_BYTES = 32;
const GUEST_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const AUTHENTICATED_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

function randomToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token), 'utf8').digest('hex');
}

function normalizeEmail(email) {
  if (email === null || email === undefined || email === '') {
    return null;
  }

  const normalized = String(email).trim().toLowerCase();
  if (!normalized || normalized.length > 200) {
    const error = new Error('A valid account email address is required.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  return normalized;
}

function normalizeSessionId(sessionOrId) {
  const value =
    sessionOrId && typeof sessionOrId === 'object'
      ? sessionOrId.id
      : sessionOrId;

  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    const error = new Error('A valid session identifier is required.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  return id;
}

function ttlForAccount(accountEmail) {
  return accountEmail
    ? AUTHENTICATED_SESSION_TTL_MS
    : GUEST_SESSION_TTL_MS;
}

function expiryForAccount(accountEmail, now = Date.now()) {
  return new Date(now + ttlForAccount(accountEmail));
}

function isSecureCookie() {
  return (
    process.env.NODE_ENV === 'production' ||
    String(process.env.SSL_ENABLED || '').toLowerCase() === 'true'
  );
}

function cookieOptions(expiresAt) {
  const options = {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
  };

  if (expiresAt) {
    const expires = new Date(expiresAt);
    options.expires = expires;
    options.maxAge = Math.max(0, expires.getTime() - Date.now());
  }

  return options;
}

function mapSession(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    accountEmail: row.account_email || null,
    tokenHash: row.token_hash,
    csrfTokenHash: row.csrf_token_hash,
    expiresAt: new Date(row.expires_at),
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at) : null,
    createdAt: row.created_at ? new Date(row.created_at) : null,
    updatedAt: row.updated_at ? new Date(row.updated_at) : null,
    authenticated: Boolean(row.account_email),
  };
}

function safeHashComparison(candidateToken, expectedHash) {
  const candidateHash = hashToken(
    typeof candidateToken === 'string' ? candidateToken : ''
  );

  const candidateBuffer = Buffer.from(candidateHash, 'hex');
  const expectedIsValid =
    typeof expectedHash === 'string' && /^[a-f0-9]{64}$/i.test(expectedHash);
  const expectedBuffer = Buffer.from(
    expectedIsValid ? expectedHash : '0'.repeat(64),
    'hex'
  );

  const matches = crypto.timingSafeEqual(candidateBuffer, expectedBuffer);
  return expectedIsValid && matches;
}

async function createSession(options = {}) {
  const accountEmail = normalizeEmail(
    options.accountEmail ?? options.email ?? null
  );
  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = hashToken(token);
  const csrfTokenHash = hashToken(csrfToken);
  const now = new Date();
  const expiresAt = expiryForAccount(accountEmail, now.getTime());

  const [result] = await pool.execute(
    `INSERT INTO cv_sessions
      (token_hash, csrf_token_hash, account_email, expires_at, last_seen_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      tokenHash,
      csrfTokenHash,
      accountEmail,
      expiresAt,
      now,
      now,
      now,
    ]
  );

  const session = {
    id: Number(result.insertId),
    accountEmail,
    tokenHash,
    csrfTokenHash,
    expiresAt,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
    authenticated: Boolean(accountEmail),
  };

  return {
    session,
    token,
    csrfToken,
    expiresAt,
  };
}

async function createGuestSession() {
  return createSession();
}

async function createAuthenticatedSession(accountEmail) {
  return createSession({ accountEmail });
}

async function loadSession(token, options = {}) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 512) {
    return null;
  }

  const tokenHash = hashToken(token);
  const [rows] = await pool.execute(
    `SELECT id, token_hash, csrf_token_hash, account_email, expires_at,
            last_seen_at, created_at, updated_at
       FROM cv_sessions
      WHERE token_hash = ?
      LIMIT 1`,
    [tokenHash]
  );

  if (!rows.length) {
    return null;
  }

  const session = mapSession(rows[0]);
  const now = Date.now();

  if (!session.expiresAt || session.expiresAt.getTime() <= now) {
    await pool.execute('DELETE FROM cv_sessions WHERE id = ?', [session.id]);
    return null;
  }

  if (options.touch !== false) {
    const lastSeenTime = session.lastSeenAt
      ? session.lastSeenAt.getTime()
      : 0;

    if (now - lastSeenTime >= TOUCH_INTERVAL_MS) {
      const touchedAt = new Date(now);
      const expiresAt = expiryForAccount(session.accountEmail, now);

      const [result] = await pool.execute(
        `UPDATE cv_sessions
            SET last_seen_at = ?, expires_at = ?, updated_at = ?
          WHERE id = ? AND token_hash = ? AND expires_at > ?`,
        [
          touchedAt,
          expiresAt,
          touchedAt,
          session.id,
          tokenHash,
          touchedAt,
        ]
      );

      if (!result.affectedRows) {
        return null;
      }

      session.lastSeenAt = touchedAt;
      session.updatedAt = touchedAt;
      session.expiresAt = expiresAt;
    }
  }

  return session;
}

async function rotateSession(sessionOrId, options = {}) {
  const sessionId = normalizeSessionId(sessionOrId);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT id, account_email, expires_at
         FROM cv_sessions
        WHERE id = ?
        LIMIT 1
        FOR UPDATE`,
      [sessionId]
    );

    if (!rows.length || new Date(rows[0].expires_at).getTime() <= Date.now()) {
      if (rows.length) {
        await connection.execute('DELETE FROM cv_sessions WHERE id = ?', [
          sessionId,
        ]);
      }
      await connection.commit();
      return null;
    }

    const accountEmail = Object.prototype.hasOwnProperty.call(
      options,
      'accountEmail'
    )
      ? normalizeEmail(options.accountEmail)
      : normalizeEmail(rows[0].account_email);

    const token = randomToken();
    const csrfToken = randomToken();
    const tokenHash = hashToken(token);
    const csrfTokenHash = hashToken(csrfToken);
    const now = new Date();
    const expiresAt = expiryForAccount(accountEmail, now.getTime());

    await connection.execute(
      `UPDATE cv_sessions
          SET token_hash = ?, csrf_token_hash = ?, account_email = ?,
              expires_at = ?, last_seen_at = ?, updated_at = ?
        WHERE id = ?`,
      [
        tokenHash,
        csrfTokenHash,
        accountEmail,
        expiresAt,
        now,
        now,
        sessionId,
      ]
    );

    await connection.commit();

    return {
      session: {
        id: sessionId,
        accountEmail,
        tokenHash,
        csrfTokenHash,
        expiresAt,
        lastSeenAt: now,
        updatedAt: now,
        authenticated: Boolean(accountEmail),
      },
      token,
      csrfToken,
      expiresAt,
    };
  } catch (error) {
    try {
      await connection.rollback();
    } catch (_) {
      // Preserve the original database error.
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function attachAccount(sessionOrId, accountEmail) {
  return rotateSession(sessionOrId, {
    accountEmail: normalizeEmail(accountEmail),
  });
}

async function destroySession(sessionOrId) {
  const sessionId = normalizeSessionId(sessionOrId);
  const [result] = await pool.execute(
    'DELETE FROM cv_sessions WHERE id = ?',
    [sessionId]
  );
  return result.affectedRows > 0;
}

async function destroySessionByToken(token) {
  if (typeof token !== 'string' || !token) {
    return false;
  }

  const [result] = await pool.execute(
    'DELETE FROM cv_sessions WHERE token_hash = ?',
    [hashToken(token)]
  );
  return result.affectedRows > 0;
}

async function cleanupExpiredSessions(now = new Date()) {
  const cutoff = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(cutoff.getTime())) {
    throw new TypeError('A valid cleanup date is required.');
  }

  const [result] = await pool.execute(
    'DELETE FROM cv_sessions WHERE expires_at <= ?',
    [cutoff]
  );
  return result.affectedRows;
}

function verifyCsrfToken(candidateToken, sessionOrHash) {
  const expectedHash =
    sessionOrHash && typeof sessionOrHash === 'object'
      ? sessionOrHash.csrfTokenHash || sessionOrHash.csrf_token_hash
      : sessionOrHash;

  return safeHashComparison(candidateToken, expectedHash);
}

function getTokenFromRequest(request) {
  if (!request) {
    return null;
  }

  if (request.cookies && typeof request.cookies[COOKIE_NAME] === 'string') {
    return request.cookies[COOKIE_NAME];
  }

  return null;
}

function setSessionCookie(response, token, expiresAt) {
  if (!response || typeof response.cookie !== 'function') {
    throw new TypeError('An Express response is required to set a session cookie.');
  }
  if (typeof token !== 'string' || !token) {
    throw new TypeError('A session token is required.');
  }

  response.cookie(COOKIE_NAME, token, cookieOptions(expiresAt));
}

function clearSessionCookie(response) {
  if (!response || typeof response.clearCookie !== 'function') {
    throw new TypeError(
      'An Express response is required to clear a session cookie.'
    );
  }

  response.clearCookie(COOKIE_NAME, cookieOptions());
}

async function ensureSession(request, response) {
  const token = getTokenFromRequest(request);

  if (token) {
    const session = await loadSession(token);

    if (session) {
      return {
        session,
        token,
        expiresAt: session.expiresAt,
      };
    }

    clearSessionCookie(response);
  }

  const created = await createGuestSession();
  setSessionCookie(response, created.token, created.expiresAt);
  return created;
}

module.exports = {
  COOKIE_NAME,
  GUEST_SESSION_TTL_MS,
  AUTHENTICATED_SESSION_TTL_MS,
  createSession,
  createGuestSession,
  createAuthenticatedSession,
  loadSession,
  findByToken: loadSession,
  getByToken: loadSession,
  ensureSession,
  rotateSession,
  attachAccount,
  destroySession,
  destroySessionByToken,
  cleanupExpiredSessions,
  cleanupExpired: cleanupExpiredSessions,
  verifyCsrfToken,
  verifyCsrf: verifyCsrfToken,
  getTokenFromRequest,
  setSessionCookie,
  setCookie: setSessionCookie,
  clearSessionCookie,
  clearCookie: clearSessionCookie,
  hashToken,
};