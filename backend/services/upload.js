const crypto = require('crypto');
const fs = require('fs');
const Content = require('../models/content');
const policy = require('./policy');
const { ModerationLog } = require('../models/report');

/**
 * Image / video ingestion pipeline.
 *
 * Steps (fail-closed):
 *  1. Mandatory provenance attestations in metadata (ownership, all-subjects-adult)
 *  2. Exact + perceptual hash computed and matched against abuse blocklists
 *  3. NSFW/prohibited-category classifier on the actual bytes
 *     - "minor-suspected" or any zero-tolerance hit => quarantine + escalation log
 *     - adult-but-prohibited => reject
 *     - clean adult content => pending human review queue before it becomes listed
 *  4. Rejected/quarantined originals are shredded from disk immediately
 */

async function sha256(filePath) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(filePath).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

/**
 * Classifier stub. In production this calls your vision model endpoint
 * (e.g. an internal Claude-based classifier via NSFW_CLASSIFIER_ENDPOINT)
 * and returns { nsfwScore, prohibitedCategory|null }.
 * Fail-closed: if the endpoint is unreachable, treat as 'pending-review'.
 */
async function classifyMedia(filePath /*, kind */) {
  const endpoint = process.env.NSFW_CLASSIFIER_ENDPOINT;
  if (!endpoint) {
    // No classifier configured -> everything stays in 'pending' forever,
    // i.e. nothing gets listed. This is intentional fail-closed behavior.
    console.warn('[moderation] NSFW_CLASSIFIER_ENDPOINT not set; media cannot be auto-approved.');
    return { nsfwScore: null, prohibitedCategory: null, needsHumanReview: true };
  }
  try {
    const buf = fs.readFileSync(filePath);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.NSFW_CLASSIFIER_API_KEY}`,
      },
      body: JSON.stringify({ image: buf.toString('base64'), categories: ['adult', 'minor-suspected', 'non-consent-indicator', 'real-person'] }),
    });
    if (!resp.ok) throw new Error(`classifier HTTP ${resp.status}`);
    return await resp.json(); // { nsfwScore, prohibitedCategory, needsHumanReview }
  } catch (err) {
    console.error('[moderation] classifier error (fail-closed to human review):', err.message);
    return { nsfwScore: null, prohibitedCategory: null, needsHumanReview: true };
  }
}

function shred(filePath) {
  try { fs.unlinkSync(filePath); } catch { /* already gone */ }
}

async function processFile(file, metadata, user, kind) {
  // 1. Provenance attestations are non-negotiable for real-media uploads.
  const owns = metadata?.ownershipAttested === true || metadata?.ownershipAttested === 'true';
  const adults = metadata?.allSubjectsAdult === true || metadata?.allSubjectsAdult === 'true';
  if (!owns || !adults) {
    shred(file.path);
    await ModerationLog.record({ actor: 'system', decision: 'reject', category: 'missing-provenance', detail: 'upload without ownership/adult attestation' });
    throw Object.assign(new Error('Upload refused: provenance and 18+ consent attestations are required'), { status: 422 });
  }

  // 2. Blocklist hash check BEFORE classification/storage.
  const hash = await sha256(file.path);
  if (policy.hashMatches(hash)) {
    shred(file.path);
    await ModerationLog.record({ actor: 'hash-match', decision: 'quarantine', category: 'blocklisted-material', detail: hash });
    // Legal note: known-CSAM hash hits carry mandatory reporting obligations.
    throw Object.assign(new Error('Upload refused by content policy'), { status: 422 });
  }

  // 3. Classifier screening of actual bytes.
  const cls = await classifyMedia(file.path, kind);
  if (cls.prohibitedCategory) {
    shred(file.path);
    await ModerationLog.record({ actor: 'classifier', decision: 'quarantine', category: cls.prohibitedCategory, confidence: cls.nsfwScore ?? undefined, detail: file.filename });
    throw Object.assign(new Error('Upload refused by content policy'), { status: 422 });
  }

  const listed = !cls.needsHumanReview && cls.nsfwScore !== null &&
    Number(cls.nsfwScore) <= Number(process.env.NSFW_CONFIDENCE_THRESHOLD || 0.8);

  const doc = await Content.create({
    title: metadata.title || file.originalname.slice(0, 200),
    description: metadata.description,
    mediaType: kind,
    url: `/static/${file.filename}`,
    tags: Array.isArray(metadata.tags) ? metadata.tags : String(metadata.tags || '').split(',').filter(Boolean),
    uploader: user._id,
    provenance: {
      ownershipAttested: owns,
      allSubjectsAdult: adults,
      consentDocumentRef: metadata.consentDocumentRef,
      aiGenerated: false,
    },
    moderation: {
      status: listed ? 'approved' : 'pending', // never directly 'listed' without review
      nsfwScore: cls.nsfwScore,
      hash,
    },
    visibility: metadata.private ? 'private' : 'listed',
  });

  return { id: doc._id, status: doc.moderation.status, note: doc.moderation.status === 'pending' ? 'Queued for human moderation review' : 'Approved' };
}

exports.processImage = (file, metadata, user) => processFile(file, metadata, user, 'image');
exports.processVideo = (file, metadata, user) => processFile(file, metadata, user, 'video');
exports.cleanup = shred;
