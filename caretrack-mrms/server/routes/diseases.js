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

// GET /api/diseases?search=&patientId=&severity=
router.get('/', requireRole('admin', 'clinician'), (req, res) => {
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

  res.json(diseases.map(enrich));
});

// GET /api/diseases/:id
router.get('/:id', requireRole('admin', 'clinician'), (req, res) => {
  const disease = store.getById('diseases', req.params.id);
  if (!disease) return res.status(404).json({ error: 'Diagnosis not found' });
  res.json(enrich(disease));
});

// POST /api/diseases
router.post('/', requireRole('admin', 'clinician'), (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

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
router.put('/:id', requireRole('admin', 'clinician'), (req, res) => {
  const existing = store.getById('diseases', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Diagnosis not found' });

  const errors = validate({ ...existing, ...req.body });
  if (errors.length) return res.status(400).json({ error: errors.join(', ') });

  const { patientId, icdCode, name, description, severity, diagnosisDate } = req.body;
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
