const {
  required, isString, oneOf, isInt,
  isArrayOfStrings, isJsonObject,
} = require('../middleware/validate');

exports.searchSchema = {
  query: [isString(200)],
  tags: [isArrayOfStrings({ max: 20 })],
  page: [isInt({ min: 1, max: 10000 })],
  limit: [isInt({ min: 1, max: 50 })],
};

exports.advancedSearchSchema = {
  operators: [isJsonObject],
  filters: [isJsonObject],
  page: [isInt({ min: 1, max: 10000 })],
  limit: [isInt({ min: 1, max: 50 })],
};

// Metadata attached to uploads - provenance attestations are mandatory.
exports.metadataSchema = {
  title: [required, isString(200)],
  mediaType: [oneOf(['image', 'video'])],
  tags: [isArrayOfStrings({ max: 25 })],
  ownershipAttested: [(v) => (v === true || v === 'true' ? null : 'You must attest that you own this material')],
  allSubjectsAdult: [(v) => (v === true || v === 'true' ? null : 'You must attest every depicted person is 18+')],
};

exports.img2imgSchema = {
  image: [required],                       // content id of requester-owned source
  style: [isString(60)],
  options: [isJsonObject],
};

exports.img2videoSchema = {
  image: [required],
  duration: [required, isInt({ min: 1, max: 30 })],
  options: [isJsonObject],
};
