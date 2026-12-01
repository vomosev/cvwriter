const express = require('express');
const { rateLimit } = require('express-rate-limit');
const AuthController = require('../controllers/authController');
const { loadSession, loadOptionalSession, requireCsrf } = require('../middleware/auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many sign-in attempts. Please wait before trying again.'
    }
  }
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many account creation attempts. Please wait before trying again.'
    }
  }
});

router.get('/session', loadOptionalSession, AuthController.getSession);
router.post('/signup', signupLimiter, loadSession, requireCsrf, AuthController.signup);
router.post('/login', loginLimiter, loadSession, requireCsrf, AuthController.login);
router.post('/logout', loadSession, requireCsrf, AuthController.logout);

module.exports = router;