const express = require('express');
const AuthController = require('../controllers/authController');

const router = express.Router();

router.get('/session', AuthController.session);

module.exports = router;