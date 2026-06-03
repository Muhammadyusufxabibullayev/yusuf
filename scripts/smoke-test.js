/**
 * Lightweight smoke test for the core logic (no HTTP / Express needed).
 * Exercises the security helpers and the JSON data store.
 *
 *   node scripts/smoke-test.js
 */

const assert = require('assert');
const security = require('../server/security');
const store = require('../server/store');

let passed = 0;
function check(label, fn) {
  try { fn(); passed++; console.log('  PASS  ' + label); }
  catch (e) { console.error('  FAIL  ' + label + ' -> ' + e.message); process.exitCode = 1; }
}

console.log('\nSecurity helpers');
check('password hash + verify (correct password)', () => {
  const h = security.hashPassword('secret123');
  assert.ok(h.startsWith('scrypt$'));
  assert.strictEqual(security.verifyPassword('secret123', h), true);
});
check('password verify rejects wrong password', () => {
  const h = security.hashPassword('secret123');
  assert.strictEqual(security.verifyPassword('wrong', h), false);
});
check('JWT sign + verify roundtrip', () => {
  const token = security.signToken({ id: 'u-1', role: 'admin' }, 'test-secret', 60);
  const payload = security.verifyToken(token, 'test-secret');
  assert.strictEqual(payload.role, 'admin');
});
check('JWT rejects tampered token', () => {
  const token = security.signToken({ id: 'u-1', role: 'admin' }, 'test-secret', 60);
  const tampered = token.slice(0, -2) + 'xx';
  assert.throws(() => security.verifyToken(tampered, 'test-secret'));
});
check('JWT rejects expired token', () => {
  const token = security.signToken({ id: 'u-1' }, 'test-secret', -1);
  assert.throws(() => security.verifyToken(token, 'test-secret'));
});

console.log('\nData store');
store.initStore();
check('seed users have hashed passwords', () => {
  const users = store.getAll('users');
  assert.ok(users.length >= 3);
  users.forEach((u) => assert.ok(u.password.startsWith('scrypt$')));
});
check('admin default credentials verify', () => {
  const admin = store.getAll('users').find((u) => u.username === 'admin');
  assert.strictEqual(security.verifyPassword('admin123', admin.password), true);
});
check('relational integrity: every patient doctor exists or is null', () => {
  const docIds = new Set(store.getAll('doctors').map((d) => d.id));
  store.getAll('patients').forEach((p) => {
    assert.ok(p.doctorId === null || docIds.has(p.doctorId));
  });
});
check('relational integrity: every disease belongs to a patient', () => {
  const patIds = new Set(store.getAll('patients').map((p) => p.id));
  store.getAll('diseases').forEach((d) => assert.ok(patIds.has(d.patientId)));
});
check('CRUD roundtrip on doctors (insert -> update -> remove)', () => {
  const id = store.generateId('doc');
  store.insert('doctors', { id, name: 'Test Doc', specialty: 'X', department: 'General Practice' });
  assert.ok(store.getById('doctors', id));
  store.update('doctors', id, { specialty: 'Cardiology' });
  assert.strictEqual(store.getById('doctors', id).specialty, 'Cardiology');
  assert.strictEqual(store.remove('doctors', id), true);
  assert.strictEqual(store.getById('doctors', id), null);
});

console.log('\nDoctor login accounts');
check('seeded doctors each have a linked login account', () => {
  const docUsers = store.getAll('users').filter((u) => u.role === 'doctor');
  assert.ok(docUsers.length >= 5);
  docUsers.forEach((u) => {
    assert.ok(u.doctorId, 'doctor user must have a doctorId');
    assert.ok(store.getById('doctors', u.doctorId), 'doctorId must reference a real doctor');
  });
});
check('doctor default credentials verify (akarimova / doctor123)', () => {
  const doc = store.getAll('users').find((u) => u.username === 'akarimova');
  assert.ok(doc && doc.role === 'doctor');
  assert.strictEqual(security.verifyPassword('doctor123', doc.password), true);
});

console.log('\n' + passed + ' checks passed.\n');
