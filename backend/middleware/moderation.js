const moderation = require('../services/moderation');

/**
 * Mandatory safety gate for /api/upload* and /api/convert*.
 *
 * Order of checks (fail-closed at every step):
 *  1. Authentication (valid account, not suspended)
 *  2. Server-side record of successful identity-based 18+ verification
 *  3. Prompt/metadata pre-screen against prohibited categories
 *     (minors, non-consent, real-person likeness without consent, etc.)
 *
 * The per-file classifier screening happens in the service layer after the
 * bytes are received; anything failing there is deleted before persisting.
 */
module.exports = async function moderationGate(req, res, next) {
  try {
    await moderation.authenticate(req);
    await moderation.requireAdultVerified(req);

    const textToScreen = [
      req.body?.prompt,
      req.body?.style,
      req.body?.title,
      typeof req.body?.metadata === 'string' ? req.body.metadata : JSON.stringify(req.body?.metadata || {}),
    ].filter(Boolean).join('\n');

    const verdict = await moderation.screenText(textToScreen);
    if (!verdict.allowed) {
      return res.status(422).json({
        error: 'Request refused by content policy',
        reason: verdict.reason,
      });
    }
    next();
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    // Fail closed: if the moderation pipeline itself errors out, refuse.
    console.error('[moderation-gate] fail-closed:', err.message);
    return res.status(503).json({ error: 'Moderation service unavailable; request refused' });
  }
};
