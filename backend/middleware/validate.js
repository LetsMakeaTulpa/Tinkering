const validator = require('validator');

/**
 * Minimal, dependency-light schema validation helper.
 * `schema` is an object of field -> rule functions; runs against req[source].
 */
exports.validate = (schema, source = 'body') => (req, res, next) => {
  const errors = [];
  for (const [field, rules] of Object.entries(schema)) {
    const value = req[source][field];
    for (const rule of rules) {
      const msg = rule(value, field, req[source]);
      if (msg) { errors.push(msg); break; }
    }
  }
  if (errors.length) return res.status(400).json({ error: 'Validation failed', details: errors });
  next();
};

// Reusable rules -------------------------------------------------------------
exports.required = (v, f) => (v === undefined || v === null || v === '' ? `${f} is required` : null);

exports.isString = (max) => (v, f) => {
  if (v === undefined) return null;
  if (typeof v !== 'string') return `${f} must be a string`;
  if (v.length > max) return `${f} exceeds ${max} characters`;
  // Reject control chars & Mongo operator injection early (defense in depth).
  if (/[\u0000-\u001f\u007f]/.test(v)) return `${f} contains invalid characters`;
  if (/\$where|\$func|\beval\b/i.test(v)) return `${f} contains disallowed syntax`;
  return null;
};

exports.isEmail = (v, f) => (!v || validator.isEmail(v) ? null : `${f} must be a valid email`);

exports.isStrongPassword = (v, f) => {
  if (v === undefined) return null;
  if (typeof v !== 'string' || v.length < 10) return `${f} must be at least 10 characters`;
  return null;
};

exports.oneOf = (opts) => (v, f) => {
  if (v === undefined) return null;
  return opts.includes(v) ? null : `${f} must be one of: ${opts.join(', ')}`;
};

exports.isInt = ({ min, max }) => (v, f) => {
  if (v === undefined) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return `${f} must be an integer between ${min} and ${max}`;
  return null;
};

exports.isArrayOfStrings = ({ max = 50, itemMax = 64 }) => (v, f) => {
  if (v === undefined) return null;
  const arr = Array.isArray(v) ? v : String(v).split(',');
  if (arr.length > max) return `${f}: too many items (max ${max})`;
  if (arr.some((x) => typeof x !== 'string' || x.length > itemMax)) return `${f}: items must be short strings`;
  return null;
};

exports.isJsonObject = (v, f) => {
  if (v === undefined) return null;
  try {
    const obj = typeof v === 'string' ? JSON.parse(v) : v;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return null;
  } catch { /* fallthrough */ }
  return `${f} must be a JSON object`;
};
