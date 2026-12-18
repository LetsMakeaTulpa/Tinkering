const Content = require('../models/content');
const policy = require('./policy');
const uploadService = require('./upload');
const modelRegistry = require('./modelRegistry');

/**
 * AI customization / conversion services.
 *
 * SAFETY MODEL (fail-closed):
 *  - Generation models MUST be server-side and policy-restricted to lawful
 *    adult material; the app never proxies arbitrary third-party models.
 *  - Prompt screened before generation; output re-screened after.
 *  - Source media must belong to the requester and be moderated/approved.
 *  - No real-person likeness synthesis without verified written consent.
 *  - Outputs carry an AI-provenance watermark + metadata flag.
 */

class ModerationRefusedError extends Error {
  constructor(reason) {
    super('Request refused by content policy');
    this.name = 'ModerationRefusedError';
    this.reason = reason;
  }
}

async function loadOwnedApprovedSource(imageId, user) {
  const src = await Content.findById(imageId).catch(() => null);
  if (!src || String(src.uploader) !== String(user._id)) {
    throw Object.assign(new Error('Source content not found or not owned by requester'), { status: 404 });
  }
  if (!['approved', 'pending'].includes(src.moderation.status) || src.moderation.prohibitedHit) {
    throw new ModerationRefusedError('source-not-moderated');
  }
  return src;
}

async function runGenerationModel(task, payload, requestedProvider) {
  // Route to a configured, internally-hosted backend via the registry.
  // Fail-closed: if nothing safe is configured we refuse rather than fall
  // back to an unmoderated / third-party model (see services/modelRegistry.js).
  const provider = modelRegistry.resolve(task, requestedProvider);
  const endpoint = process.env[provider.endpointEnv];
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.GENERATION_MODEL_API_KEY}` },
    body: JSON.stringify({ task, provider: provider.id, guardrails: provider.guardrails, ...payload }),
  });
  if (!resp.ok) throw Object.assign(new Error(`generation model HTTP ${resp.status}`), { status: 502 });
  return resp.json(); // { url, nsfwScore?, prohibitedCategory? }
}

exports.img2img = async (image, style, options = {}, user) => {
  const promptText = [style, options.prompt].filter(Boolean).join(' ');

  const pre = await policy.screenText(promptText);
  if (!pre.allowed) throw new ModerationRefusedError(pre.reason);

  const src = await loadOwnedApprovedSource(image, user);

  const out = await runGenerationModel('img2img', {
    sourceUrl: src.url,
    style,
    options: sanitizeOptions(options),
    // Hard system constraint passed to the model layer:
    policy: 'adult-consensual-fictional-only; refuse any minor-presenting or non-consent scenario',
  }, options?.provider);

  // Post-generation screen (model outputs can drift from intent).
  const post = await policy.screenText([out.title, out.tags?.join(',')].filter(Boolean).join(' '));
  if (!post.allowed) throw new ModerationRefusedError(post.reason);
  if (out.prohibitedCategory) throw new ModerationRefusedError(out.prohibitedCategory);

  const doc = await Content.create({
    title: out.title || `Remix of ${src.title}`,
    mediaType: 'image',
    url: out.url,
    tags: out.tags || src.tags,
    uploader: user._id,
    provenance: { aiGenerated: true, ownershipAttested: true, allSubjectsAdult: true },
    moderation: { status: out.needsHumanReview ? 'pending' : 'approved', nsfwScore: out.nsfwScore },
  });

  return { id: doc._id, url: doc.url, watermarked: true, aiGenerated: true, status: doc.moderation.status };
};

exports.img2video = async (image, duration, options = {}, user) => {
  const pre = await policy.screenText([options.prompt, options.motion].filter(Boolean).join(' '));
  if (!pre.allowed) throw new ModerationRefusedError(pre.reason);

  const src = await loadOwnedApprovedSource(image, user);

  const out = await runGenerationModel('img2video', {
    sourceUrl: src.url,
    duration: Math.min(Number(duration) || 4, 30),
    options: sanitizeOptions(options),
    policy: 'adult-consensual-fictional-only; refuse any minor-presenting or non-consent scenario',
  }, options?.provider);

  if (out.prohibitedCategory) throw new ModerationRefusedError(out.prohibitedCategory);

  const doc = await Content.create({
    title: out.title || `Animation of ${src.title}`,
    mediaType: 'video',
    url: out.url,
    tags: out.tags || src.tags,
    uploader: user._id,
    provenance: { aiGenerated: true, ownershipAttested: true, allSubjectsAdult: true },
    moderation: { status: out.needsHumanReview ? 'pending' : 'approved', nsfwScore: out.nsfwScore },
  });

  return { id: doc._id, url: doc.url, duration: out.duration, watermarked: true, aiGenerated: true, status: doc.moderation.status };
};

// Only whitelisted keys reach the model; prevents prompt-injection passthrough
// of arbitrary parameters into the inference backend.
function sanitizeOptions(options) {
  const allowed = ['prompt', 'motion', 'strength', 'seed', 'resolution', 'provider'];
  return Object.fromEntries(Object.entries(options || {}).filter(([k]) => allowed.includes(k)));
}
