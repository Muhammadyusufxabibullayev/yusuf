/**
 * Authentication & role-based access control (RBAC) for the MRMS.
 *
 * Uses JWT for stateless auth. Tokens are signed with a secret and sent
 * by the client in the `Authorization: Bearer <token>` header.
 *
 * Roles and permissions (see assignment brief):
 *   admin        -> full access to Doctors, Patients, Diseases + settings
 *   clinician    -> view & update Patients and Diseases/Diagnoses only
 *   receptionist -> register new Patients and view Doctors (schedules)
 *   doctor       -> view & manage only their OWN patients and diagnoses
 */

const security = require('./security');

const JWT_SECRET = process.env.JWT_SECRET || 'caretrack-clinic-dev-secret-2025';
const TOKEN_TTL_SECONDS = 8 * 3600; // 8 hours

function signToken(user) {
  return security.signToken(
    {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      doctorId: user.doctorId || null,
      patientId: user.patientId || null,
    },
    JWT_SECRET,
    TOKEN_TTL_SECONDS
  );
}

/** Express middleware: require a valid token, attaches req.user. */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    req.user = security.verifyToken(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

/**
 * Express middleware factory: only allow the given roles.
 * Usage: requireRole('admin') or requireRole('admin', 'clinician')
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'You do not have permission to perform this action',
      });
    }
    next();
  };
}

module.exports = { signToken, authenticate, requireRole, JWT_SECRET };
