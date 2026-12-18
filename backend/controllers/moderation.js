const Report = require('../models/report');

exports.policy = (_req, res) => {
  // Surfaced in the UI so users see the rules before interacting.
  res.json({
    allowed: [
      'Adult (18+, identity-verified) content only',
      'Fictional/AI-generated adult material depicting clearly adult characters',
      'User-owned material with documented consent of every depicted person',
    ],
    prohibited: [
      'Any depiction or implication of minors or persons under 18 (including "aged-up" or ambiguous-looking subjects)',
      'Non-consensual sexual content, including intimate-image abuse ("revenge porn")',
      'Sexual violence, coercion, or incest-themed content',
      'Real-person likenesses without written consent (incl. deepfakes of public figures)',
      'Bestiality and other unlawful categories',
      'Content that would violate local law in the requesting user\u2019s jurisdiction',
    ],
    enforcement: [
      'Automated classifier screening on upload, search indexing, and generation',
      'Hash-matching against known abusive-material blocklists (e.g. NCMEC/StopNCII)',
      'Human moderation queue for borderline items; fail-closed pending review',
      'Illegal-category hits are refused, quarantined, and reported to authorities where required by law',
    ],
  });
};

exports.report = async (req, res, next) => {
  try {
    const { contentId, reason } = req.body;
    if (!contentId || !reason) return res.status(400).json({ error: 'contentId and reason are required' });

    const report = await Report.create({ reporter: req.user._id, contentId, reason });
    res.status(201).json({ id: report._id, status: 'received' });
  } catch (error) {
    next(error);
  }
};
