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
  const doctors = store.getAll('doctors');
  const patients = store.getAll('patients');
  const diseases = store.getAll('diseases');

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
    recentPatients,
  });
});

module.exports = router;
