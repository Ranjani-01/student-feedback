// routes/auth.js
const express = require('express');
const router = express.Router();
const { getLogin, getRegister, login, register, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.get('/login', getLogin);
router.get('/register', getRegister);
router.post('/login', login);
router.post('/register', register);
router.get('/logout', logout);
router.get('/me', protect, getMe);

module.exports = router;
