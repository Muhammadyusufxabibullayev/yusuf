/**
 * Security helpers built on Node's native `crypto` module.
 * This keeps the project dependency-light (Express is the only external
 * package) while still using industry-standard techniques:
 *
 *   - Passwords: salted scrypt hashing (never stored in plain text)
 *   - Sessions:  signed JWT (HMAC-SHA256), verified on every request
 */

const crypto = require('crypto');

/* ----------------------------- passwords ----------------------------- */

/** Hash a password with a random salt using scrypt. */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/** Verify a password against a stored "scrypt$salt$hash" string. */
function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(derived, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/* -------------------------------- JWT -------------------------------- */

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

/** Sign a payload into a compact JWT (HS256). */
function signToken(payload, secret, expiresInSec = 8 * 3600) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + expiresInSec };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(body))}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/** Verify a JWT and return its payload, or throw if invalid/expired. */
function verifyToken(token, secret) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('Malformed token');

  const data = `${parts[0]}.${parts[1]}`;
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const sigBuf = Buffer.from(parts[2]);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Invalid signature');
  }

  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
    throw new Error('Token expired');
  }
  return payload;
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
