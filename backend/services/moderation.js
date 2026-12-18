const jwt = require('jsonwebtoken');
const User = require('../models/user');
const policy = require('./policy');

/**
 * Thin wrappers reused by the moderation gate so it stays decoupled from
 * Express middleware internals. All checks are server-side only.
 */

async function authenticate(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw Object.assign(new Error('Authentication required for uploads and generation'), { status: 401 });

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch { throw Object.assign(new Error('Invalid or expired token'), { status: 401 }); }

  const user = await User.findById(payload.sub);
  if (!user || user.suspendedAt) throw Object.assign(new Error('Account not available'), { status: 401 });
  req.user = user;
}

async function requireAdultVerified(req) {
  // Re-read from DB - never trust the JWT claim alone.
  const fresh = await User.findById(req.user._id).lean();
  if (!fresh || !fresh.adultVerified) {
    throw Object.assign(new Error('Identity-based 18+ verification required before uploading or generating content'), { status: 403 });
  }
}

module.exports = { authenticate, requireAdultVerified, screenText: policy.screenText };
