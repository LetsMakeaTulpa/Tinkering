const mongoose = require('mongoose');
const { Schema } = mongoose;

// Audit log of every moderation decision (required for legal defensibility).
const ModerationLogSchema = new Schema(
  {
    content: { type: Schema.Types.ObjectId, ref: 'Content' },
    actor: { type: String, enum: ['classifier', 'hash-match', 'human', 'system'] },
    decision: {
      type: String,
      enum: ['approve', 'reject', 'quarantine', 'escalate', 'refused-request'],
      required: true,
    },
    category: String,          // e.g. 'minor-suspected', 'non-consensual', 'real-person-likeness'
    confidence: Number,
    detail: String,
  },
  { timestamps: true },
);

const ReportSchema = new Schema(
  {
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'Content', required: true },
    reason: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ['received', 'reviewing', 'actioned', 'dismissed'], default: 'received' },
  },
  { timestamps: true },
);

ModerationLogSchema.statics.record = function record(entry) {
  return ModerationLog.create(entry).catch((e) => console.error('[modlog]', e.message));
};

module.exports = {
  ModerationLog: mongoose.model('ModerationLog', ModerationLogSchema),
  Report: mongoose.model('Report', ReportSchema),
};
