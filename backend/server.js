require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');

const apiRoutes = require('./routes/api');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const moderationGate = require('./middleware/moderation');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Security & parsing middleware
// ---------------------------------------------------------------------------
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(bodyParser.json({ limit: process.env.JSON_LIMIT || '2mb' }));
app.use(mongoSanitize()); // strips $-operators / dot-injection from user input

// Global rate limit + a stricter one for AI generation endpoints (they are costly)
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));
app.use(
  '/api/convert',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }),
);

// ---------------------------------------------------------------------------
// Mandatory safety gate: every content-producing route passes through the
// NSFW filter + age-gate before anything is stored or generated.
// Requests without proof of an 18+ verified session are rejected here.
// ---------------------------------------------------------------------------
app.use('/api/upload', moderationGate);
app.use('/api/convert', moderationGate);

// Static storage for uploaded/generated assets (mounted AFTER the gate so
// files can never bypass moderation checks at write time).
app.use('/static', express.static(process.env.STORAGE_DIR || 'uploads'));

app.use('/api', apiRoutes);

app.get('/health', (_req, res) => res.json({ status: 'ok', db: mongoose.connection.readyState === 1 }));

// 404 + centralized error handling
app.use(notFound);
app.use(errorHandler);

// ---------------------------------------------------------------------------
// Database connection
// ---------------------------------------------------------------------------
async function start() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('[warn] MONGODB_URI is not set - running in degraded mode.');
    console.warn('[warn] Set it in .env (see .env.example) and restart.');
  } else {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      console.log('[db] connected');
    } catch (err) {
      console.error('[db] connection failed:', err.message);
      process.exitCode = 1;
    }
  }
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

if (require.main === module) start();

module.exports = app;
