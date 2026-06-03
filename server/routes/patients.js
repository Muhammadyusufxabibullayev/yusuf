/**
 * Patient routes (CRUD) + full patient profile.
 *
 * Access:
 *   GET           -> admin, clinician, receptionist
 *   GET /:id/profile (with doctor + diseases) -> admin, clinician
 *   POST          -> admin, receptionist (register new patients)
 *   PUT           -> admin, clinician (view & update)
 *   DELETE        -> admin only (also removes the patient's disease records)
 */

const express = require('express');
const store = require('../store');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);

const STATUSES = ['Under treatment', 'Under observation', 'Recovered', 'Critical'];

function validate(body) {
  const errors = [];
  if (!body.name || !body.name.trim()) errors.push('Name is required');
  if (!body.dob) errors.push('Date of birth is required');
  if (!body.gender) errors.push('Gender is required');
  if (body.status && !STATUSES.includes(body.status)) {
    errors.push('Status must be one of: ' + STATUSES.join(', '));
  }
  return errors;
}

function enrich(patient) {
  const doctor = patient.doctorId ? store.getById('doctors', patient.doctorId) : null;
  const diseaseCount = store
    .getAll('diseases')
    .filter((d) => d.patientId === patient.id).length;
  return {
    ...patient,
    doctorName: doctor ? doctor.name : null,
    doctorSpecialty: doctor ? doctor.specialty : null,
    diseaseCount,
  };
}

/** A doctor or patient may only access their permitted scope. Others: always true. */
function canAccessPatient(req, patient) {
  if (req.user.role === 'patient') return patient.id === req.user.patientId;
  if (req.user.role !== 'doctor') return true;
  return patient.doctorId === req.user.doctorId;
}

// GET /api/patients?search=&doctorId=
router.get('/', (req, res) => {
  let patients = store.getAll('patients');
  const { search, doctorId } = req.query;

  if (search) {
    const q = search.toLowerCase();
    patients = patients.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q)
    );
  }

  // A doctor may only ever see their own patients; patients only see themselves.
  if (req.user.role === 'doctor') {
    patients = patients.filter((p) => p.doctorId === req.user.doctorId);
  } else if (req.user.role === 'patient') {
    patients = patients.filter((p) => p.id === req.user.patientId);
  } else if (doctorId) {
    patients = patients.filter((p) => p.doctorId === doctorId);
  }

  res.json(patients.map(enrich));
});

// GET /api/patients/:id/profile  -> full profile (doctor + all diseases)
router.get('/:id/profile', requireRole('admin', 'clinician', 'doctor', 'patient'), (req, res) => {
  const patient = store.getById('patients', req.params.id);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });
  if (!canAccessPatient(req, patient)) {
    return res.status(403).json({ error: 'You do not have permission to view this patient' });
  }

  const doctor = patient.doctorId ? store.getById('doctors', patient.doctorId) : null;
  const diseases = store
    .getAll('diseases')
    .filter((d) => d.patientId === patient.id)
    .sort((a, b) => (a.diagnosisDate < b.diagnosisDate ? 1 : -1));

  const account = store.getAll('users').find((u) => u.role === 'patient' && u.patientId === patient.id);

  res.json({ ...patient, doctor, diseases, username: account ? account.username : null });
});

// GET /api/patients/:id
router.get('/:id', (req, res) => {
  const patient = store.getById('patients', req.params.id);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });
  if (!canAccessPatient(req, patient)) {
    return res.status(403).json({ error: 'You do not have permission to view this patient' });
  }
  const account = store.getAll('users').find((u) => u.role === 'patient' && u.patientId === patient.id);
  res.json({ ...enrich(patient), username: account ? account.username : null });
});

// POST /api/patients
router.post('/', requireRole('admin', 'receptionist'), (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { name, dob, gender, phone, address, doctorId, email, status } = req.body;

  if (doctorId && !store.getById('doctors', doctorId)) {
    return res.status(400).json({ error: 'Assigned doctor does not exist' });
  }

  const patient = {
    id: store.generateId('pat'),
    name: name.trim(),
    dob,
    gender,
    phone: (phone || '').trim(),
    email: (email || '').trim(),
    address: (address || '').trim(),
    doctorId: doctorId || null,
    status: status || 'Under observation',
    createdAt: new Date().toISOString(),
  };
  store.insert('patients', patient);
  res.status(201).json(enrich(patient));
});

// PUT /api/patients/:id
router.put('/:id', requireRole('admin', 'clinician', 'doctor', 'patient'), (req, res) => {
  const security = require('../security');
  const existing = store.getById('patients', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Patient not found' });
  if (!canAccessPatient(req, existing)) {
    return res.status(403).json({ error: 'You do not have permission to update this patient' });
  }

  const errors = validate({ ...existing, ...req.body });
  
  // Find linked user account
  const account = store.getAll('users').find((u) => u.role === 'patient' && u.patientId === req.params.id);
  const newUsername = req.body.username !== undefined ? String(req.body.username).trim() : null;
  const newPassword = req.body.password ? String(req.body.password) : null;

  if (newUsername !== null) {
    if (!newUsername) errors.push('Username is required');
    else {
      const dupe = store.getAll('users').find(
        (u) => u.username.toLowerCase() === newUsername.toLowerCase() && u.id !== (account ? account.id : null)
      );
      if (dupe) errors.push('Username is already taken');
    }
  }
  if (newPassword !== null && newPassword.length < 6) {
    errors.push('Password must be at least 6 characters');
  }

  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { name, dob, gender, phone, address, doctorId, email, status } = req.body;

  if (doctorId && !store.getById('doctors', doctorId)) {
    return res.status(400).json({ error: 'Assigned doctor does not exist' });
  }

  // A doctor or patient cannot reassign the patient's doctor.
  const nextDoctorId =
    (req.user.role === 'doctor' || req.user.role === 'patient')
      ? existing.doctorId
      : doctorId !== undefined
      ? doctorId || null
      : existing.doctorId;

  // A patient cannot change their own observation status.
  const nextStatus =
    req.user.role === 'patient'
      ? existing.status
      : status ?? existing.status;

  const updated = store.update('patients', req.params.id, {
    name: name?.trim() ?? existing.name,
    dob: dob ?? existing.dob,
    gender: gender ?? existing.gender,
    phone: phone?.trim() ?? existing.phone,
    email: email?.trim() ?? existing.email,
    address: address?.trim() ?? existing.address,
    doctorId: nextDoctorId,
    status: nextStatus,
  });

  // keep the linked user account in sync
  if (account) {
    const changes = { name: updated.name };
    if (newUsername) changes.username = newUsername;
    if (newPassword) changes.password = security.hashPassword(newPassword);
    store.update('users', account.id, changes);
  }

  res.json(enrich(updated));
});

// DELETE /api/patients/:id
router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = store.getById('patients', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Patient not found' });

  // cascade: remove all disease records belonging to this patient
  store.removeWhere('diseases', (d) => d.patientId === req.params.id);
  store.remove('patients', req.params.id);
  res.json({ success: true });
});

module.exports = router;
