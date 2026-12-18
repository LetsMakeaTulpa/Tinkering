const Content = require('../models/content');

/**
 * Basic keyword + tag search.
 * Input is validated (see validators/schemas.js) and sanitized globally,
 * and all values are passed to Mongo as bound query params - never
 * interpolated into $where / eval anywhere in this codebase.
 */
exports.searchContent = async (req, res, next) => {
  try {
    const { query, tags, page, limit } = req.query;

    // Only adult-verified users may retrieve any listing (checked in middleware).
    const results = await Content.search({
      query,
      tags: typeof tags === 'string' ? tags.split(',') : tags || [],
      page: Number(page) || 1,
      limit: Math.min(Number(limit) || 24, 50),
      requester: req.user,
    });

    res.json(results);
  } catch (error) {
    next(error);
  }
};

/**
 * Advanced structured search with explicit operator objects
 * (AND / OR / NOT on tags, date ranges, media type, sort).
 */
exports.advancedSearch = async (req, res, next) => {
  try {
    const { operators, filters, page, limit } = req.query;
    const results = await Content.advancedSearch({
      operators: typeof operators === 'string' ? JSON.parse(operators) : operators || {},
      filters: typeof filters === 'string' ? JSON.parse(filters) : filters || {},
      page: Number(page) || 1,
      limit: Math.min(Number(limit) || 24, 50),
      requester: req.user,
    });
    res.json(results);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return res.status(400).json({ error: 'operators/filters must be valid JSON' });
    }
    next(error);
  }
};
