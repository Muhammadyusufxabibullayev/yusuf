/**
 * Disease / Diagnosis routes (CRUD).
 *
 * Access:
 *   GET    -> admin, clinician
 *   POST   -> admin, clinician
 *   PUT    -> admin, clinician
 *   DELETE -> admin only
 *
 * Each disease belongs to exactly one patient (patientId).
 */

const express = require('express');
const store = require('../store');
const { authenticate, requireRole } = require('../auth');

const router = express.Router();

router.use(authenticate);

const SEVERITIES = ['Mild', 'Moderate', 'Severe', 'Critical'];

function validate(body) {
  const errors = [];
  if (!body.patientId) errors.push('Patient is required');
  else if (!store.getById('patients', body.patientId)) errors.push('Patient does not exist');
  if (!body.icdCode || !body.icdCode.trim()) errors.push('ICD code is required');
  if (!body.name || !body.name.trim()) errors.push('Diagnosis name is required');
  if (body.severity && !SEVERITIES.includes(body.severity)) {
    errors.push('Severity must be one of: ' + SEVERITIES.join(', '));
  }
  return errors;
}

function enrich(disease) {
  const patient = store.getById('patients', disease.patientId);
  return { ...disease, patientName: patient ? patient.name : null };
}

/** A doctor may only touch diagnoses of patients assigned to them. */
function doctorOwnsPatient(req, patientId) {
  if (req.user.role !== 'doctor') return true;
  const patient = store.getById('patients', patientId);
  return !!patient && patient.doctorId === req.user.doctorId;
}

// GET /api/diseases?search=&patientId=&severity=
router.get('/', requireRole('admin', 'clinician', 'doctor', 'patient'), (req, res) => {
  let diseases = store.getAll('diseases');
  const { search, patientId, severity } = req.query;

  if (search) {
    const q = search.toLowerCase();
    diseases = diseases.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.icdCode.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q)
    );
  }
  if (patientId) diseases = diseases.filter((d) => d.patientId === patientId);
  if (severity) diseases = diseases.filter((d) => d.severity === severity);

  // doctors only see diagnoses of their own patients
  if (req.user.role === 'doctor') {
    const mine = new Set(
      store.getAll('patients').filter((p) => p.doctorId === req.user.doctorId).map((p) => p.id)
    );
    diseases = diseases.filter((d) => mine.has(d.patientId));
  } else if (req.user.role === 'patient') {
    // patients only see their own diagnoses
    diseases = diseases.filter((d) => d.patientId === req.user.patientId);
  }

  res.json(diseases.map(enrich));
});

// GET /api/diseases/:id
router.get('/:id', requireRole('admin', 'clinician', 'doctor', 'patient'), (req, res) => {
  const disease = store.getById('diseases', req.params.id);
  if (!disease) return res.status(404).json({ error: 'Diagnosis not found' });
  if (req.user.role === 'patient') {
    if (disease.patientId !== req.user.patientId) {
      return res.status(403).json({ error: 'You can only view your own diagnoses' });
    }
  } else if (!doctorOwnsPatient(req, disease.patientId)) {
    return res.status(403).json({ error: 'You can only view your own patients\' diagnoses' });
  }
  res.json(enrich(disease));
});

// POST /api/diseases
router.post('/', requireRole('admin', 'clinician', 'doctor'), (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });
  if (!doctorOwnsPatient(req, req.body.patientId)) {
    return res.status(403).json({ error: 'You can only add diagnoses for your own patients' });
  }

  const { patientId, icdCode, name, description, severity, diagnosisDate } = req.body;
  const disease = {
    id: store.generateId('dis'),
    patientId,
    icdCode: icdCode.trim().toUpperCase(),
    name: name.trim(),
    description: (description || '').trim(),
    severity: severity || 'Mild',
    diagnosisDate: diagnosisDate || new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };
  store.insert('diseases', disease);
  res.status(201).json(enrich(disease));
});

// PUT /api/diseases/:id
router.put('/:id', requireRole('admin', 'clinician', 'doctor'), (req, res) => {
  const existing = store.getById('diseases', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Diagnosis not found' });
  if (!doctorOwnsPatient(req, existing.patientId)) {
    return res.status(403).json({ error: 'You can only edit your own patients\' diagnoses' });
  }

  const errors = validate({ ...existing, ...req.body });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { patientId, icdCode, name, description, severity, diagnosisDate } = req.body;
  // a doctor cannot move a diagnosis to a patient that is not theirs
  if (patientId && !doctorOwnsPatient(req, patientId)) {
    return res.status(403).json({ error: 'You can only assign diagnoses to your own patients' });
  }

  const updated = store.update('diseases', req.params.id, {
    patientId: patientId ?? existing.patientId,
    icdCode: icdCode ? icdCode.trim().toUpperCase() : existing.icdCode,
    name: name?.trim() ?? existing.name,
    description: description?.trim() ?? existing.description,
    severity: severity ?? existing.severity,
    diagnosisDate: diagnosisDate ?? existing.diagnosisDate,
  });
  res.json(enrich(updated));
});

// DELETE /api/diseases/:id
router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = store.getById('diseases', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Diagnosis not found' });
  store.remove('diseases', req.params.id);
  res.json({ success: true });
});

module.exports = router;
