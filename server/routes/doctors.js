/**
 * Doctor routes (CRUD) + linked login account.
 *
 * Every doctor has a linked user account (role "doctor", with a doctorId)
 * so the doctor can sign in and manage only their own patients & diagnoses.
 *
 * Access:
 *   GET    -> any authenticated user (read only)
 *   POST   -> admin only (also creates the doctor's login account)
 *   PUT    -> admin only (can also update username / reset password)
 *   DELETE -> admin only (also removes the login account, detaches patients)
 */

const express = require('express');
const store = require('../store');
const security = require('../security');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);

/** Find the login account linked to a doctor (if any). */
function userForDoctor(doctorId) {
  return store.getAll('users').find((u) => u.role === 'doctor' && u.doctorId === doctorId) || null;
}

/** Case-insensitive username uniqueness check (optionally excluding one user id). */
function usernameTaken(username, exceptUserId) {
  const u = username.trim().toLowerCase();
  return store
    .getAll('users')
    .some((x) => x.username.toLowerCase() === u && x.id !== exceptUserId);
}

function validateBase(body) {
  const errors = [];
  if (!body.name || !body.name.trim()) errors.push('Name is required');
  if (!body.specialty || !body.specialty.trim()) errors.push('Specialty is required');
  if (!body.department || !body.department.trim()) errors.push('Department is required');
  return errors;
}

// GET /api/doctors?search=&department=&specialty=&visitTime=
router.get('/', (req, res) => {
  let doctors = store.getAll('doctors');
  const { search, department, specialty, visitTime } = req.query;

  if (search) {
    const q = search.toLowerCase();
    doctors = doctors.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.specialty || '').toLowerCase().includes(q) ||
        (d.department || '').toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q)
    );
  }
  if (department) {
    doctors = doctors.filter((d) => d.department === department);
  }
  if (specialty) {
    doctors = doctors.filter((d) => d.specialty === specialty);
  }
  if (visitTime) {
    doctors = doctors.filter((d) => d.visitTime === visitTime);
  }

  const patients = store.getAll('patients');
  const withMeta = doctors.map((d) => {
    const account = userForDoctor(d.id);
    return {
      ...d,
      patientCount: patients.filter((p) => p.doctorId === d.id).length,
      username: account ? account.username : null,
    };
  });

  res.json(withMeta);
});

// GET /api/doctors/:id
router.get('/:id', (req, res) => {
  const doctor = store.getById('doctors', req.params.id);
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });

  const account = userForDoctor(doctor.id);
  const patients = store.getAll('patients').filter((p) => p.doctorId === doctor.id);
  res.json({ ...doctor, patients, username: account ? account.username : null });
});

// POST /api/doctors  (creates doctor + login account)
router.post('/', requireRole('admin'), (req, res) => {
  const body = req.body || {};
  const errors = validateBase(body);

  const username = (body.username || '').trim();
  const password = body.password || '';
  if (!username) errors.push('Username is required');
  else if (usernameTaken(username)) errors.push('Username is already taken');
  if (!password || password.length < 6) errors.push('Password must be at least 6 characters');

  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const doctor = {
    id: store.generateId('doc'),
    name: body.name.trim(),
    specialty: body.specialty.trim(),
    department: body.department.trim(),
    phone: (body.phone || '').trim(),
    email: (body.email || '').trim(),
    visitTime: (body.visitTime || '').trim(),
    createdAt: new Date().toISOString(),
  };
  store.insert('doctors', doctor);

  const account = {
    id: store.generateId('u'),
    username,
    password: security.hashPassword(password),
    name: doctor.name,
    role: 'doctor',
    doctorId: doctor.id,
  };
  store.insert('users', account);

  res.status(201).json({ ...doctor, username: account.username, patientCount: 0 });
});

// PUT /api/doctors/:id  (update doctor + optionally username / password)
router.put('/:id', (req, res) => {
  const isSelf = req.user.role === 'doctor' && req.user.doctorId === req.params.id;
  const isAdmin = req.user.role === 'admin';

  if (!isAdmin && !isSelf) {
    return res.status(403).json({ error: 'You do not have permission to perform this action' });
  }

  const existing = store.getById('doctors', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Doctor not found' });

  const body = req.body || {};
  const errors = validateBase({ ...existing, ...body });

  const account = userForDoctor(existing.id);
  const newUsername = body.username !== undefined ? String(body.username).trim() : null;
  const newPassword = body.password ? String(body.password) : null;

  if (newUsername !== null) {
    if (!newUsername) errors.push('Username is required');
    else if (usernameTaken(newUsername, account ? account.id : null)) errors.push('Username is already taken');
  }
  if (newPassword !== null && newPassword.length < 6) {
    errors.push('Password must be at least 6 characters');
  }
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const updated = store.update('doctors', req.params.id, {
    name: body.name?.trim() ?? existing.name,
    specialty: body.specialty?.trim() ?? existing.specialty,
    department: body.department?.trim() ?? existing.department,
    phone: body.phone?.trim() ?? existing.phone,
    email: body.email?.trim() ?? existing.email,
    visitTime: body.visitTime?.trim() ?? existing.visitTime,
    image: body.image !== undefined ? body.image : existing.image,
    experience: body.experience !== undefined ? body.experience?.trim() : existing.experience,
    license: body.license !== undefined ? body.license?.trim() : existing.license,
  });

  // keep the linked account in sync (create one if it somehow doesn't exist)
  if (account) {
    const changes = { name: updated.name };
    if (newUsername) changes.username = newUsername;
    if (newPassword) changes.password = security.hashPassword(newPassword);
    store.update('users', account.id, changes);
  } else if (newUsername && newPassword) {
    store.insert('users', {
      id: store.generateId('u'),
      username: newUsername,
      password: security.hashPassword(newPassword),
      name: updated.name,
      role: 'doctor',
      doctorId: updated.id,
    });
  }

  const finalAccount = userForDoctor(updated.id);
  res.json({ ...updated, username: finalAccount ? finalAccount.username : null });
});

// DELETE /api/doctors/:id
router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = store.getById('doctors', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Doctor not found' });

  // detach this doctor from any patients (set doctorId to null)
  store.getAll('patients').forEach((p) => {
    if (p.doctorId === req.params.id) {
      store.update('patients', p.id, { doctorId: null });
    }
  });

  // remove the linked login account
  const account = userForDoctor(req.params.id);
  if (account) store.remove('users', account.id);

  store.remove('doctors', req.params.id);
  res.json({ success: true });
});

module.exports = router;
