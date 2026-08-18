const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // { id, orgId, role, name, email }
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Restrict to specific roles
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// SUPER_ADMIN (platform owner) bypasses tenant scoping; everyone else is
// locked to their own orgId regardless of what's in the request body/query.
function scopedOrgId(req) {
  return req.user.role === 'SUPER_ADMIN' ? (req.query.orgId || req.user.orgId) : req.user.orgId;
}

module.exports = { authenticate, requireRole, scopedOrgId };
