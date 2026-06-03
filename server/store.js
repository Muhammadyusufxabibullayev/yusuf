/**
 * Simple JSON-file backed data store for the CareTrack MRMS.
 *
 * All data lives in a single file (data/db.json). The store provides
 * generic helpers (getAll, getById, insert, update, remove) plus
 * persistence. On first run it seeds the database and hashes the
 * default user passwords with bcrypt.
 */

const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./security');
const { seedData } = require('./data/seed');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

let db = null;

/** Read the database from disk into memory. */
function load() {
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  db = JSON.parse(raw);
  db.referrals = db.referrals || [];
}

/** Persist the in-memory database to disk (pretty printed). */
function save() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

/**
 * Initialise the store. Creates and seeds db.json if it does not exist,
 * hashing the seed user passwords. Otherwise just loads the file.
 */
function initStore() {
  if (!fs.existsSync(DB_PATH)) {
    const seeded = JSON.parse(JSON.stringify(seedData));
    seeded.users = seeded.users.map((u) => ({
      ...u,
      password: hashPassword(u.password),
    }));
    db = seeded;
    save();
    console.log('[store] Created and seeded new database at', DB_PATH);
  } else {
    load();
    console.log('[store] Loaded existing database from', DB_PATH);
  }
}

/** Generate a short unique id with a prefix, e.g. "doc-ab12cd". */
function generateId(prefix) {
  const random = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}-${time}${random}`;
}

/* ----------------------------- generic CRUD ----------------------------- */

function getAll(collection) {
  return db[collection] || [];
}

function getById(collection, id) {
  return (db[collection] || []).find((item) => item.id === id) || null;
}

function insert(collection, item) {
  db[collection].push(item);
  save();
  return item;
}

function update(collection, id, changes) {
  const list = db[collection] || [];
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return null;
  list[index] = { ...list[index], ...changes, id };
  save();
  return list[index];
}

function remove(collection, id) {
  const list = db[collection] || [];
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return false;
  list.splice(index, 1);
  save();
  return true;
}

/** Remove all items in a collection matching a predicate. Returns count. */
function removeWhere(collection, predicate) {
  const list = db[collection] || [];
  let removed = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    if (predicate(list[i])) {
      list.splice(i, 1);
      removed++;
    }
  }
  if (removed > 0) save();
  return removed;
}

module.exports = {
  initStore,
  generateId,
  getAll,
  getById,
  insert,
  update,
  remove,
  removeWhere,
  DB_PATH,
};
