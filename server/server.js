/**
 * CareTrack Clinic - Medical Records Management System (MRMS)
 * Express.js application entry point.
 *
 * - Serves the static frontend from /public
 * - Exposes a JSON REST API under /api
 * - Stores all data in a single JSON file (server/data/db.json)
 */

const path = require('path');
const express = require('express');
const store = require('./store');

const authRoutes = require('./routes/auth');
const doctorRoutes = require('./routes/doctors');
const patientRoutes = require('./routes/patients');
const diseaseRoutes = require('./routes/diseases');
const statsRoutes = require('./routes/stats');
const referralRoutes = require('./routes/referrals');
const userRoutes = require('./routes/users');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialise (and seed if needed) the JSON data store before serving.
store.initStore();

// --- middleware ---
app.use(express.json());

// simple request logger
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()}  ${req.method}  ${req.url}`);
  next();
});

// --- API routes ---
app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/diseases', diseaseRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/users', userRoutes);

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'CareTrack MRMS' }));

// --- static frontend ---
app.use(express.static(path.join(__dirname, '..', 'public')));

// SPA fallback: send index.html for any non-API GET route
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// --- error handler ---
app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log('\n  CareTrack Clinic MRMS is running');
  console.log(`  Open: http://localhost:${PORT}\n`);
  console.log('  Default logins:');
  console.log('    Administrator -> admin     / admin123');
  console.log('    Clinician     -> clinician / clinic123');
  console.log('    Receptionist  -> reception / reception123\n');
});

module.exports = app;
// Trigger watch reload for users db seed
