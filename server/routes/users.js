/**
 * Users routes (CRUD).
 *
 * Access: Admin only.
 */

const express = require('express');
const store = require('../store');
const { hashPassword } = require('../security');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);
router.use(requireRole('admin'));

const ROLES = ['admin', 'clinician', 'receptionist', 'doctor', 'patient'];

function validate(body, existingId = null) {
  const errors = [];
  if (!body.username) errors.push('Username is required');
  else {
    const q = body.username.toLowerCase();
    const dupe = store.getAll('users').find(
      (u) => u.username.toLowerCase() === q && u.id !== existingId
    );
    if (dupe) errors.push('Username already exists');
  }

  if (!body.name) errors.push('Name is required');
  if (!body.email) errors.push('Email is required');
  
  if (body.role && !ROLES.includes(body.role)) {
    errors.push('Role must be one of: ' + ROLES.join(', '));
  }

  if (body.role === 'doctor' && !body.doctorId) {
    errors.push('Doctor ID is required for doctor accounts');
  }

  if (body.role === 'patient' && !body.patientId) {
    errors.push('Patient ID is required for patient accounts');
  }

  return errors;
}

function sanitize(user) {
  if (!user) return null;
  const { password, ...rest } = user;
  return rest;
}

// GET /api/users
router.get('/', (req, res) => {
  let list = store.getAll('users');
  const { search, role } = req.query;

  if (search) {
    const q = search.toLowerCase();
    list = list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }

  if (role) {
    list = list.filter((u) => u.role === role);
  }

  res.json(list.map(sanitize));
});

// GET /api/users/:id
router.get('/:id', (req, res) => {
  const user = store.getById('users', req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(sanitize(user));
});

// POST /api/users
router.post('/', (req, res) => {
  const errors = validate(req.body || {});
  if (!req.body.password) errors.push('Password is required');
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { username, name, role, email, doctorId, patientId, password } = req.body;
  const user = {
    id: store.generateId('u'),
    username: username.trim(),
    password: hashPassword(password),
    name: name.trim(),
    role: role || 'clinician',
    email: email.trim(),
    doctorId: role === 'doctor' ? doctorId : null,
    patientId: role === 'patient' ? patientId : null,
    createdAt: new Date().toISOString(),
  };

  store.insert('users', user);
  res.status(201).json(sanitize(user));
});

// PUT /api/users/:id
router.put('/:id', (req, res) => {
  const existing = store.getById('users', req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  // Self protection checks
  const isSelf = req.user.id === existing.id;
  if (isSelf) {
    if (req.body.role && req.body.role !== 'admin') {
      return res.status(400).json({ error: 'You cannot change your own admin role' });
    }
  }

  const errors = validate({ ...existing, ...req.body }, existing.id);
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { username, name, role, email, doctorId, patientId, password } = req.body;
  
  const updates = {
    username: username ? username.trim() : existing.username,
    name: name ? name.trim() : existing.name,
    role: role ? role : existing.role,
    email: email ? email.trim() : existing.email,
    doctorId: role === 'doctor' ? doctorId : (role ? null : existing.doctorId),
    patientId: role === 'patient' ? patientId : (role ? null : existing.patientId),
  };

  if (password && password.trim().length > 0) {
    updates.password = hashPassword(password);
  }

  const updated = store.update('users', req.params.id, updates);
  res.json(sanitize(updated));
});

// DELETE /api/users/:id
router.delete('/:id', (req, res) => {
  const existing = store.getById('users', req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  if (req.user.id === existing.id) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }

  if (existing.role === 'admin') {
    return res.status(400).json({ error: 'Super Adminni oʻchirish taqiqlangan' });
  }

  store.remove('users', req.params.id);
  res.json({ success: true });
});

module.exports = router;
