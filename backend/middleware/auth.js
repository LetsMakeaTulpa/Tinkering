const jwt = require('jsonwebtoken');
const User = require('../models/user');

/** Verifies JWT and attaches req.user. */
exports.requireAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required' });

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || user.suspendedAt) return res.status(401).json({ error: 'Account not available' });

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Age gate: content access requires a server-side record of successful
 * identity-based 18+ verification. A stale JWT claim is NOT trusted on its
 * own - we re-read the user document.
 */
exports.requireAdultVerified = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!req.user.adultVerified) {
    return res.status(403).json({
      error: 'Age verification required',
      hint: 'Complete /api/auth/age-verify with an approved identity provider first.',
    });
  }
  next();
};

/** Role check for moderator/admin endpoints. */
exports.requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.some((r) => req.user.roles.includes(r))) {
    return res.status(403).json({ error: 'Insufficient privileges' });
  }
  next();
};
