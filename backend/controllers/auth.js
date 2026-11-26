const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const ageVerification = require('../services/ageVerification');

const sign = (user) =>
  jwt.sign(
    { sub: user._id.toString(), adultVerified: user.adultVerified },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );

exports.register = async (req, res, next) => {
  try {
    const { email, password, displayName } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

    // NOTE: we do NOT trust a client-side "I am 18" checkbox. Registration
    // only creates an account; content access requires the identity-based
    // age verification below.
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ error: 'Account already exists' });

    const user = await User.create({
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      displayName: displayName || email.split('@')[0],
    });

    res.status(201).json({ token: sign(user), user: user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: (email || '').toLowerCase() });
    const ok = user && (await bcrypt.compare(password || '', user.passwordHash));
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    res.json({ token: sign(user), user: user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
};

exports.me = async (req, res) => res.json({ user: req.user.toPublicJSON() });

/**
 * Starts/completes third-party identity-based age verification (18+).
 * Provider must confirm legal adulthood from government ID / credit bureau
 * signals. Self-declaration is never sufficient.
 */
exports.ageVerify = async (req, res, next) => {
  try {
    const result = await ageVerification.verify(req.user, req.body);
    if (!result.verified) {
      return res.status(403).json({ error: 'Age verification failed', session: result });
    }
    req.user.adultVerified = true;
    req.user.ageVerifiedAt = new Date();
    req.user.ageVerificationProvider = result.provider;
    await req.user.save();

    res.json({ token: sign(req.user), user: req.user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
};
