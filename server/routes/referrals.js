/**
 * Referrals routes (CRUD).
 *
 * Access:
 *   GET    -> admin, clinician, doctor, receptionist
 *   POST   -> admin, clinician, doctor
 *   PUT    -> admin, clinician, doctor
 *   DELETE -> admin only
 */

const express = require('express');
const store = require('../store');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);

const PRIORITIES = ['normal', 'urgent', 'emergency'];

function validate(body) {
  const errors = [];
  if (!body.patientId) errors.push('Patient is required');
  else if (!store.getById('patients', body.patientId)) errors.push('Patient does not exist');

  if (!body.doctorId) errors.push('Doctor is required');
  else if (!store.getById('doctors', body.doctorId)) errors.push('Doctor does not exist');

  if (body.priority && !PRIORITIES.includes(body.priority)) {
    errors.push('Priority must be one of: ' + PRIORITIES.join(', '));
  }
  return errors;
}

function enrich(ref) {
  const patient = store.getById('patients', ref.patientId);
  const doctor = store.getById('doctors', ref.doctorId);
  return {
    ...ref,
    patientName: patient ? patient.name : 'Unknown Patient',
    patientPhone: patient ? patient.phone : '',
    doctorName: doctor ? doctor.name : 'Unknown Doctor',
    doctorSpecialty: doctor ? doctor.specialty : ''
  };
}

// GET /api/referrals?search=&patientId=&doctorId=&priority=
router.get('/', requireRole('admin', 'clinician', 'doctor', 'receptionist', 'patient'), (req, res) => {
  let referrals = store.getAll('referrals');
  const { search, patientId, doctorId, priority } = req.query;

  // Enrich all first so we can search by patient/doctor name easily
  let enriched = referrals.map(enrich);

  if (search) {
    const q = search.toLowerCase();
    enriched = enriched.filter(
      (r) =>
        r.patientName.toLowerCase().includes(q) ||
        r.doctorName.toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q)
    );
  }

  if (patientId) enriched = enriched.filter((r) => r.patientId === patientId);
  if (doctorId) enriched = enriched.filter((r) => r.doctorId === doctorId);
  if (priority) enriched = enriched.filter((r) => r.priority === priority);

  // Doctors only see referrals involving them (as the referred doctor or primary doctor of the patient)
  if (req.user.role === 'doctor') {
    const doctorId = req.user.doctorId;
    enriched = enriched.filter((r) => {
      if (r.doctorId === doctorId) return true;
      const patient = store.getById('patients', r.patientId);
      return patient && patient.doctorId === doctorId;
    });
  } else if (req.user.role === 'patient') {
    // patients only see referrals belonging to them
    enriched = enriched.filter((r) => r.patientId === req.user.patientId);
  }

  res.json(enriched);
});

// GET /api/referrals/:id
router.get('/:id', requireRole('admin', 'clinician', 'doctor', 'receptionist', 'patient'), (req, res) => {
  const ref = store.getById('referrals', req.params.id);
  if (!ref) return res.status(404).json({ error: 'Referral not found' });
  
  if (req.user.role === 'patient') {
    if (ref.patientId !== req.user.patientId) {
      return res.status(403).json({ error: 'You do not have permission to view this referral' });
    }
  } else if (req.user.role === 'doctor') {
    // Doctor ownership validation
    const doctorId = req.user.doctorId;
    const patient = store.getById('patients', ref.patientId);
    const isAssignedPatient = patient && patient.doctorId === doctorId;
    if (ref.doctorId !== doctorId && !isAssignedPatient) {
      return res.status(403).json({ error: 'You do not have permission to view this referral' });
    }
  }

  res.json(enrich(ref));
});

// POST /api/referrals
router.post('/', requireRole('admin', 'clinician', 'doctor'), (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { patientId, doctorId, priority, reason, institution, referralNumber, term, responsibleDoctor, receivingStaff } = req.body;
  const ref = {
    id: store.generateId('ref'),
    patientId,
    doctorId,
    priority: priority || 'normal',
    reason: (reason || '').trim(),
    institution: (institution || 'CareTrack Clinic').trim(),
    referralNumber: (referralNumber || ('MRMS-' + Math.floor(100 + Math.random() * 900))).trim(),
    term: (term || '30 kun').trim(),
    responsibleDoctor: (responsibleDoctor || '').trim(),
    receivingStaff: (receivingStaff || '').trim(),
    createdAt: new Date().toISOString(),
  };
  store.insert('referrals', ref);
  res.status(201).json(enrich(ref));
});

// PUT /api/referrals/:id
router.put('/:id', requireRole('admin', 'clinician', 'doctor'), (req, res) => {
  const existing = store.getById('referrals', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Referral not found' });

  // Doctor permission validation
  if (req.user.role === 'doctor' && existing.doctorId !== req.user.doctorId) {
    const patient = store.getById('patients', existing.patientId);
    const isAssignedPatient = patient && patient.doctorId === req.user.doctorId;
    if (!isAssignedPatient) {
      return res.status(403).json({ error: 'You do not have permission to edit this referral' });
    }
  }

  const errors = validate({ ...existing, ...req.body });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { patientId, doctorId, priority, reason, institution, referralNumber, term, responsibleDoctor, receivingStaff } = req.body;
  const updated = store.update('referrals', req.params.id, {
    patientId: patientId ?? existing.patientId,
    doctorId: doctorId ?? existing.doctorId,
    priority: priority ?? existing.priority,
    reason: reason !== undefined ? reason.trim() : existing.reason,
    institution: institution !== undefined ? institution.trim() : existing.institution,
    referralNumber: referralNumber !== undefined ? referralNumber.trim() : existing.referralNumber,
    term: term !== undefined ? term.trim() : existing.term,
    responsibleDoctor: responsibleDoctor !== undefined ? responsibleDoctor.trim() : existing.responsibleDoctor,
    receivingStaff: receivingStaff !== undefined ? receivingStaff.trim() : existing.receivingStaff,
  });
  res.json(enrich(updated));
});

// DELETE /api/referrals/:id
router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = store.getById('referrals', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Referral not found' });
  store.remove('referrals', req.params.id);
  res.json({ success: true });
});

module.exports = router;
