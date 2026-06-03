/**
 * Auth routes: login and current-user lookup.
 */

const express = require('express');
const security = require('../security');
const store = require('../store');
const { signToken, authenticate } = require('../auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const user = store
    .getAll('users')
    .find((u) => u.username.toLowerCase() === String(username).toLowerCase());

  if (!user || !security.verifyPassword(password, user.password)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const token = signToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId || null,
      patientId: user.patientId || null,
    },
  });
});

// GET /api/auth/me  (verify current session)
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
