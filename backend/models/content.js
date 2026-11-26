const mongoose = require('mongoose');
const { Schema } = mongoose;

const ContentSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000 },
    mediaType: { type: String, enum: ['image', 'video'], required: true },
    url: { type: String, required: true },          // served from /static or CDN
    thumbnailUrl: { type: String },
    tags: [{ type: String, lowercase: true, trim: true }],

    uploader: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // --- Provenance & consent attestation (required for uploads) -----------
    provenance: {
      ownershipAttested: { type: Boolean, default: false },   // user owns the material
      allSubjectsAdult: { type: Boolean, default: false },    // every depicted person 18+
      consentDocumentRef: { type: String },                   // pointer to signed consent records
      aiGenerated: { type: Boolean, default: false },         // synthetic vs. photographic
    },

    // --- Moderation state ----------------------------------------------------
    moderation: {
      status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'quarantined'],
        default: 'pending',
        index: true,
      },
      nsfwScore: Number,               // classifier output (adult-content probability)
      prohibitedHit: { type: Boolean, default: false }, // illegal-category flag => quarantine + report
      hash: { type: String, index: true },              // perceptual/exact hash for blocklist matching
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      rejectReason: String,
    },

    visibility: { type: String, enum: ['private', 'listed'], default: 'listed' },
    reportedCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// Text index for keyword search; only APPROVED items are ever returned.
ContentSchema.index({ title: 'text', description: 'text', tags: 'text' });

/** Shared guard: never surface unmoderated or rejected material. */
function safeFilter(extra = {}) {
  return {
    ...extra,
    'moderation.status': 'approved',
    'moderation.prohibitedHit': false,
    visibility: 'listed',
  };
}

ContentSchema.statics.search = async function search({ query, tags, page, limit, requester }) {
  if (!requester || !requester.adultVerified) {
    const err = new Error('Adult identity verification required to browse content');
    err.status = 403;
    throw err;
  }

  const filter = safeFilter({});
  if (query) filter.$text = { $search: query };
  if (Array.isArray(tags) && tags.length) filter.tags = { $in: tags.map((t) => String(t).toLowerCase()) };

  const [items, total] = await Promise.all([
    this.find(filter)
      .sort(query ? { score: { $meta: 'textScore' } } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-provenance.consentDocumentRef')
      .lean(),
    this.countDocuments(filter),
  ]);

  return { items, page, limit, total };
};

ContentSchema.statics.advancedSearch = async function advancedSearch({ operators, filters, page, limit, requester }) {
  if (!requester || !requester.adultVerified) {
    const err = new Error('Adult identity verification required to browse content');
    err.status = 403;
    throw err;
  }

  const and = [];
  const base = safeFilter({});
  and.push(base);

  // Whitelisted operator set only - arbitrary Mongo operators are stripped by
  // sanitize-mongo and rejected by the validator schema.
  const t = (arr) => (Array.isArray(arr) ? arr.map((x) => String(x).toLowerCase()) : []);
  const all = t(operators.and), any = t(operators.or), not = t(operators.not);

  if (all.length) and.push({ tags: { $all: all } });
  if (any.length) and.push({ tags: { $in: any } });
  if (not.length) and.push({ tags: { $nin: not } });

  if (filters.mediaType && ['image', 'video'].includes(filters.mediaType)) {
    and.push({ mediaType: filters.mediaType });
  }
  if (filters.uploadedAfter || filters.uploadedBefore) {
    const range = {};
    if (filters.uploadedAfter) range.$gte = new Date(filters.uploadedAfter);
    if (filters.uploadedBefore) range.$lte = new Date(filters.uploadedBefore);
    and.push({ createdAt: range });
  }

  const sortMap = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, reports: { reportedCount: -1 } };
  const sort = sortMap[operators.sort] || sortMap.newest;

  const q = { $and: and };
  const [items, total] = await Promise.all([
    this.find(q).sort(sort).skip((page - 1) * limit).limit(limit)
      .select('-provenance.consentDocumentRef').lean(),
    this.countDocuments(q),
  ]);

  return { items, page, limit, total };
};

module.exports = mongoose.model('Content', ContentSchema);
