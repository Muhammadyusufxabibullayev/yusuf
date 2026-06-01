/**
 * Doctor routes (CRUD).
 *
 * Access:
 *   GET    -> admin, clinician, receptionist (all can view; receptionist
 *             needs doctor schedules)
 *   POST   -> admin only
 *   PUT    -> admin only
 *   DELETE -> admin only (also detaches patients from the deleted doctor)
 */

const express = require('express');
const store = require('../store');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);

function validate(body) {
  const errors = [];
  if (!body.name || !body.name.trim()) errors.push('Name is required');
  if (!body.specialty || !body.specialty.trim()) errors.push('Specialty is required');
  if (!body.department || !body.department.trim()) errors.push('Department is required');
  return errors;
}

// GET /api/doctors?search=&department=
router.get('/', (req, res) => {
  let doctors = store.getAll('doctors');
  const { search, department } = req.query;

  if (search) {
    const q = search.toLowerCase();
    doctors = doctors.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.specialty.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q)
    );
  }
  if (department) {
    doctors = doctors.filter((d) => d.department === department);
  }

  // attach patient counts for convenience
  const patients = store.getAll('patients');
  const withCounts = doctors.map((d) => ({
    ...d,
    patientCount: patients.filter((p) => p.doctorId === d.id).length,
  }));

  res.json(withCounts);
});

// GET /api/doctors/:id
router.get('/:id', (req, res) => {
  const doctor = store.getById('doctors', req.params.id);
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });

  const patients = store.getAll('patients').filter((p) => p.doctorId === doctor.id);
  res.json({ ...doctor, patients });
});

// POST /api/doctors
router.post('/', requireRole('admin'), (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { name, specialty, department, phone, email } = req.body;
  const doctor = {
    id: store.generateId('doc'),
    name: name.trim(),
    specialty: specialty.trim(),
    department: department.trim(),
    phone: (phone || '').trim(),
    email: (email || '').trim(),
    createdAt: new Date().toISOString(),
  };
  store.insert('doctors', doctor);
  res.status(201).json(doctor);
});

// PUT /api/doctors/:id
router.put('/:id', requireRole('admin'), (req, res) => {
  const existing = store.getById('doctors', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Doctor not found' });

  const errors = validate({ ...existing, ...req.body });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { name, specialty, department, phone, email } = req.body;
  const updated = store.update('doctors', req.params.id, {
    name: name?.trim() ?? existing.name,
    specialty: specialty?.trim() ?? existing.specialty,
    department: department?.trim() ?? existing.department,
    phone: phone?.trim() ?? existing.phone,
    email: email?.trim() ?? existing.email,
  });
  res.json(updated);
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

  store.remove('doctors', req.params.id);
  res.json({ success: true });
});

module.exports = router;
