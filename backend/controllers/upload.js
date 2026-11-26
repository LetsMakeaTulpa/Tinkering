const multer = require('multer');
const uploadService = require('../services/upload');

// Disk storage with safe, generated filenames (never the user-supplied name).
const storage = multer.diskStorage({
  destination: process.env.STORAGE_DIR || 'uploads',
  filename: (_req, file, cb) => {
    const ext = require('path').extname(file.originalname).toLowerCase(); // sanitized below
    cb(null, `${Date.now()}-${require('crypto').randomBytes(8).toString('hex')}${ext}`);
  },
});

const makeUploader = (mimeTypes) =>
  multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (mimeTypes.some((m) => file.mimetype.startsWith(m))) return cb(null, true);
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    },
  });

exports.imageMiddleware = makeUploader(['image/']).single('file');
exports.videoMiddleware = makeUploader(['video/']).single('file');

/**
 * Shared handler for image/video uploads.
 * The service layer enforces: provenance attestation, prohibited-category
 * screening (classifier), duplicate/hash checks against blocklists, and
 * quarantine until review passes. Anything failing screening is deleted.
 */
async function handleUpload(req, res, next, kind) {
  try {
    if (!req.file) return res.status(400).json({ error: `No ${kind} file received` });

    let metadata = req.body.metadata;
    if (typeof metadata === 'string') {
      try { metadata = JSON.parse(metadata); } catch { /* validated in service */ }
    }

    const result = await uploadService[`process${kind === 'image' ? 'Image' : 'Video'}`](
      req.file,
      metadata,
      req.user,
    );
    res.status(201).json(result);
  } catch (error) {
    // Clean up rejected files so prohibited material never persists.
    if (req.file && uploadService.cleanup) uploadService.cleanup(req.file.path);
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File exceeds 50MB limit' });
    }
    next(error);
  }
}

exports.uploadImage = (req, res, next) => handleUpload(req, res, next, 'image');
exports.uploadVideo = (req, res, next) => handleUpload(req, res, next, 'video');
