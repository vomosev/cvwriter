const express = require('express');
const AuthController = require('../controllers/authController');
const { loadOptionalSession } = require('../middleware/auth');

const router = express.Router();

router.get('/session', loadOptionalSession, AuthController.session);

module.exports = router;