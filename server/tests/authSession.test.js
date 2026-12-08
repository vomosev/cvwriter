const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const request = require('supertest');

function resolveApp(appModule) {
  return appModule.app || appModule.default || appModule;
}

function csrfToken(response) {
  return response.headers['x-csrf-token']
    || response.body.csrfToken
    || response.body.data?.csrfToken
    || response.body.session?.csrfToken;
}

function sessionBody(response) {
  return response.body.data || response.body.session || response.body;
}

function sessionCookies(response) {
  return (response.headers['set-cookie'] || [])
    .filter((cookie) => cookie.startsWith('cv_session='));
}

function activeSessionCookie(response) {
  return sessionCookies(response).find((cookie) => (
    !/cv_session=;/.test(cookie)
    && !/Max-Age=0/i.test(cookie)
    && !/Expires=Thu, 01 Jan 1970/i.test(cookie)
  ));
}

function cookieHeader(setCookie) {
  return setCookie.split(';', 1)[0];
}

const app = resolveApp(require('../app'));

describe('GET /api/auth/session', () => {
  test('creates a guest session and returns a usable CSRF token when no cookie is present', async () => {
    const response = await request(app)
      .get('/api/auth/session')
      .expect(200);

    expect(sessionBody(response).authenticated).toBe(false);
    expect(sessionBody(response).user).toBeNull();
    expect(csrfToken(response)).toEqual(expect.any(String));
    expect(csrfToken(response).length).toBeGreaterThan(0);
    expect(activeSessionCookie(response)).toEqual(expect.any(String));
  });

  test('resumes a valid guest session', async () => {
    const initial = await request(app)
      .get('/api/auth/session')
      .expect(200);

    const initialCookie = activeSessionCookie(initial);
    expect(initialCookie).toEqual(expect.any(String));

    const resumed = await request(app)
      .get('/api/auth/session')
      .set('Cookie', cookieHeader(initialCookie))
      .expect(200);

    expect(sessionBody(resumed).authenticated).toBe(false);
    expect(csrfToken(resumed)).toEqual(expect.any(String));
    expect(csrfToken(resumed).length).toBeGreaterThan(0);
  });

  test('resumes a valid authenticated session', async () => {
    const agent = request.agent(app);
    const bootstrap = await agent
      .get('/api/auth/session')
      .expect(200);

    const email = `auth-session-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
    const signup = await agent
      .post('/api/auth/signup')
      .set('X-CSRF-Token', csrfToken(bootstrap))
      .send({
        name: 'Session Test',
        firstName: 'Session',
        lastName: 'Test',
        email,
        password: 'Session!Password12345'
      });

    expect([200, 201]).toContain(signup.status);

    const resumed = await agent
      .get('/api/auth/session')
      .expect(200);

    expect(sessionBody(resumed).authenticated).toBe(true);
    expect(sessionBody(resumed).user).toBeTruthy();
    expect(csrfToken(resumed)).toEqual(expect.any(String));
    expect(csrfToken(resumed).length).toBeGreaterThan(0);
  });

  test('clears and replaces an expired or unknown session cookie', async () => {
    const unknownToken = 'definitely-unknown-session-token';
    const response = await request(app)
      .get('/api/auth/session')
      .set('Cookie', `cv_session=${unknownToken}`)
      .expect(200);

    const cookies = sessionCookies(response);
    const clearedCookie = cookies.find((cookie) => (
      /cv_session=;/.test(cookie)
      || /Max-Age=0/i.test(cookie)
      || /Expires=Thu, 01 Jan 1970/i.test(cookie)
    ));
    const replacementCookie = activeSessionCookie(response);

    expect(clearedCookie).toEqual(expect.any(String));
    expect(replacementCookie).toEqual(expect.any(String));
    expect(replacementCookie).not.toContain(unknownToken);
    expect(sessionBody(response).authenticated).toBe(false);
    expect(csrfToken(response)).toEqual(expect.any(String));
    expect(csrfToken(response).length).toBeGreaterThan(0);
  });

  test('returns 503 when session persistence is unavailable', async () => {
    let unavailableApp;

    jest.isolateModules(() => {
      jest.doMock('../services/sessionService', () => {
        const actual = jest.requireActual('../services/sessionService');
        const error = Object.assign(new Error('Database unavailable'), {
          code: 'ECONNREFUSED'
        });

        return {
          ...actual,
          ensureSession: jest.fn().mockRejectedValue(error)
        };
      });

      unavailableApp = resolveApp(require('../app'));
    });

    await request(unavailableApp)
      .get('/api/auth/session')
      .expect(503);

    jest.dontMock('../services/sessionService');
  });
});

describe('authentication enforcement', () => {
  test('protected endpoints still reject unauthenticated requests', async () => {
    await request(app)
      .get('/api/cvs')
      .expect(401);
  });
});

describe('credentialed production CORS', () => {
  test('allows the explicit production frontend origin with credentials', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    let corsConfig;

    process.env.NODE_ENV = 'production';

    jest.isolateModules(() => {
      const exported = require('../config/cors');
      corsConfig = exported.default || exported.corsOptions || exported;
    });

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }

    const corsApp = express();

    if (typeof corsConfig === 'function' && corsConfig.length === 3) {
      corsApp.use(corsConfig);
    } else if (typeof corsConfig === 'function') {
      corsApp.use(cors({
        origin: corsConfig,
        credentials: true
      }));
    } else {
      corsApp.use(cors(corsConfig));
    }

    corsApp.get('/cors-check', (req, res) => {
      res.status(204).end();
    });

    const response = await request(corsApp)
      .get('/cors-check')
      .set('Origin', 'https://cvwriter.arx-app.com')
      .expect(204);

    expect(response.headers['access-control-allow-origin'])
      .toBe('https://cvwriter.arx-app.com');
    expect(response.headers['access-control-allow-credentials'])
      .toBe('true');
    expect(response.headers['access-control-allow-origin']).not.toBe('*');
  });
});

describe('API client credentials', () => {
  test('all fetch paths include browser credentials', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../../src/lib/apiClient.js'),
      'utf8'
    );

    const fetchCalls = source.match(/\bfetch\s*\(/g) || [];
    const credentialOptions = source.match(
      /credentials\s*:\s*['"]include['"]/g
    ) || [];

    expect(fetchCalls.length).toBeGreaterThan(0);
    expect(credentialOptions.length).toBeGreaterThanOrEqual(fetchCalls.length);
    expect(source).not.toMatch(/credentials\s*:\s*['"](?:omit|same-origin)['"]/);
  });
});