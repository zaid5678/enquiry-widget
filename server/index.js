require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const enquiryRouter = require('./routes/enquiry');

const app = express();
const PORT = process.env.PORT || 3001;

// ── CORS ───────────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no origin (server-to-server, curl, etc.)
      if (!origin) return callback(null, true);
      if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error(`CORS: origin "${origin}" is not permitted`));
    },
    methods: ['POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);

// ── Body Parsing ───────────────────────────────────────────────────────────────
app.use(express.json({ limit: '64kb' }));

// ── Static (serve the demo page + widget in development) ──────────────────────
app.use('/demo', express.static(path.join(__dirname, '..', 'demo')));
app.use('/widget', express.static(path.join(__dirname, '..', 'widget', 'dist')));

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use('/api/enquiry', enquiryRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// ── 404 handler ────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[server] Unhandled error:', err.message);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n  Event Enquiry Platform`);
  console.log(`  ─────────────────────────────────`);
  console.log(`  Server running on http://localhost:${PORT}`);
  console.log(`  Health check: http://localhost:${PORT}/health`);
  console.log(`  Demo page:    http://localhost:${PORT}/demo`);
  console.log(`  API endpoint: http://localhost:${PORT}/api/enquiry\n`);
});
