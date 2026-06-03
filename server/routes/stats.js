/**
 * Dashboard statistics route.
 * Returns aggregate counts and breakdowns for the dashboard view.
 */

const express = require('express');
const store = require('../store');
const { authenticate } = require('../auth');

const router = express.Router();

router.use(authenticate);

// GET /api/stats
router.get('/', (req, res) => {
  let doctors = store.getAll('doctors');
  let patients = store.getAll('patients');
  let diseases = store.getAll('diseases');

  // Scope protections for doctor and patient roles.
  if (req.user.role === 'doctor') {
    doctors = doctors.filter((d) => d.id === req.user.doctorId);
    patients = patients.filter((p) => p.doctorId === req.user.doctorId);
    const mine = new Set(patients.map((p) => p.id));
    diseases = diseases.filter((d) => mine.has(d.patientId));
  } else if (req.user.role === 'patient') {
    patients = patients.filter((p) => p.id === req.user.patientId);
    const assignedDocId = patients[0]?.doctorId;
    doctors = doctors.filter((d) => d.id === assignedDocId);
    diseases = diseases.filter((d) => d.patientId === req.user.patientId);
  }

  // patients per department
  const byDepartment = {};
  doctors.forEach((d) => {
    byDepartment[d.department] = byDepartment[d.department] || 0;
  });
  patients.forEach((p) => {
    const doc = doctors.find((d) => d.id === p.doctorId);
    if (doc) byDepartment[doc.department] = (byDepartment[doc.department] || 0) + 1;
  });

  // diagnoses by severity
  const bySeverity = {};
  diseases.forEach((d) => {
    bySeverity[d.severity] = (bySeverity[d.severity] || 0) + 1;
  });

  // patients by gender
  const byGender = { Male: 0, Female: 0, Other: 0 };
  patients.forEach((p) => {
    if (byGender[p.gender] === undefined) byGender[p.gender] = 0;
    byGender[p.gender]++;
  });

  // patients by status
  const byStatus = {};
  patients.forEach((p) => {
    const s = p.status || 'Under observation';
    byStatus[s] = (byStatus[s] || 0) + 1;
  });

  // most recent patients
  const recentPatients = [...patients]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 5)
    .map((p) => {
      const doc = doctors.find((d) => d.id === p.doctorId);
      return { id: p.id, name: p.name, doctorName: doc ? doc.name : null, createdAt: p.createdAt };
    });

  res.json({
    totals: {
      doctors: doctors.length,
      patients: patients.length,
      diseases: diseases.length,
      departments: new Set(doctors.map((d) => d.department)).size,
    },
    byDepartment,
    bySeverity,
    byGender,
    byStatus,
    recentPatients,
  });
});

module.exports = router;
