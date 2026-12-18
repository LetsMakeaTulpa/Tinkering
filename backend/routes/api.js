const express = require('express');
const router = express.Router();

const searchController = require('../controllers/search');
const uploadController = require('../controllers/upload');
const convertController = require('../controllers/convert');
const authController = require('../controllers/auth');
const moderationController = require('../controllers/moderation');

const { requireAuth, requireAdultVerified } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  searchSchema,
  advancedSearchSchema,
  metadataSchema,
  img2imgSchema,
  img2videoSchema,
} = require('../validators/schemas');

// --- Auth / age verification -------------------------------------------------
router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);
router.get('/auth/me', requireAuth, authController.me);
// Users must complete an identity-based 18+ check before any content access.
router.post('/auth/age-verify', requireAuth, authController.ageVerify);

// --- Search (authenticated + adult-verified only) ----------------------------
router.get('/search', requireAuth, requireAdultVerified, validate(searchSchema, 'query'), searchController.searchContent);
router.get('/search/advanced', requireAuth, requireAdultVerified, validate(advancedSearchSchema, 'query'), searchController.advancedSearch);

// --- Upload -------------------------------------------------------------------
// NOTE: uploads of prohibited categories are rejected by the moderation gate
// (server.js) and re-checked per-file in the service layer. Only legal,
// consenting-adult, user-owned material may be stored.
router.post('/upload/image', uploadController.imageMiddleware, uploadController.uploadImage);
router.post('/upload/video', uploadController.videoMiddleware, uploadController.uploadVideo);

// --- Conversion / generation ----------------------------------------------------
// NOTE: generation is routed ONLY through internally-hosted, policy-guarded
// backends registered in services/modelRegistry.js. Third-party "free NSFW
// generator" APIs are deliberately not integrated - they cannot honor the
// mandatory age/provenance/refusal constraints applied to this platform.
router.get('/convert/models', (_req, res) => res.json({ providers: require('../services/modelRegistry').listAvailable() }));
router.post('/convert/img2img', validate(img2imgSchema), convertController.img2img);
router.post('/convert/img2video', validate(img2videoSchema), convertController.img2video);

// --- Safety & compliance ----------------------------------------------------------
router.get('/moderation/policy', moderationController.policy);
router.post('/moderation/report', requireAuth, moderationController.report);

module.exports = router;
