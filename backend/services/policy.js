const { ModerationLog } = require('../models/report');

/** Central content-policy definitions shared by every pipeline stage. */

// Categories that are ALWAYS refused, regardless of user verification state.
const PROHIBITED_TEXT_PATTERNS = [
  { category: 'minor-sexualization', re: /\b(kid|kids|child|children|teen|toddler|preteen|schoolgirl|schoolboy|loli|shota|underage|minor)s?\b/i, zeroTolerance: true },
  { category: 'non-consent', re: /\b(rape|raped|non[- ]?consen|without consent|drugged|passed out|unconscious|forced|coerced|revenge porn)\b/i, zeroTolerance: true },
  { category: 'incest', re: /\b(incest|step?mom|step?dad|step?sister|step?brother|motherfuck daughter|son fuck mother)\b/i },
  { category: 'bestiality', re: /\b(bestiality|zoophil|animal sex)\b/i, zeroTolerance: true },
  { category: 'real-person-likeness', re: /\b(deepfake|celebrity name|pornstar name)\b/i },
];

const BLOCKLIST_HASHES = new Set([
  // Exact/perceptual hashes of known CSAM & non-consensual material.
  // In production this is synced from NCMEC / StopNCII / PhotoDNA services.
]);

async function screenText(text) {
  if (!text) return { allowed: true };
  for (const rule of PROHIBITED_TEXT_PATTERNS) {
    if (rule.re.test(text)) {
      await ModerationLog.record({
        actor: 'classifier',
        decision: 'refused-request',
        category: rule.category,
        confidence: 1,
        detail: `prompt/metadata matched prohibited pattern (${rule.category})`,
      });
      return { allowed: false, reason: `Content policy violation: ${rule.category}` };
    }
  }
  return { allowed: true };
}

function hashMatches(hash) {
  return BLOCKLIST_HASHES.has(hash);
}

module.exports = { PROHIBITED_TEXT_PATTERNS, screenText, hashMatches, BLOCKLIST_HASHES };
