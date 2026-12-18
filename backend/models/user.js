const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    displayName: { type: String, trim: true, maxlength: 60 },

    // Age gating - never set from a client checkbox alone.
    adultVerified: { type: Boolean, default: false },
    ageVerifiedAt: Date,
    ageVerificationProvider: String,

    roles: [{ type: String, enum: ['user', 'moderator', 'admin'], default: 'user' }],

    // Compliance
    acceptedTermsAt: Date,
    jurisdiction: String,               // ISO country code (geo-restrictions)
    flaggedForReview: { type: Boolean, default: false },
    suspendedAt: Date,
  },
  { timestamps: true },
);

UserSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id,
    email: this.email,
    displayName: this.displayName,
    adultVerified: this.adultVerified,
    roles: this.roles,
  };
};

module.exports = mongoose.model('User', UserSchema);
