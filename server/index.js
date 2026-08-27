require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const cookieParser = require('cookie-parser');
const { isSetupComplete, getConfig } = require('./config');

const enquiryRouter   = require('./routes/enquiry');
const setupRouter     = require('./routes/setup');
const dashboardRouter = require('./routes/dashboard');

const app  = express();
const PORT = process.env.PORT || 3001;

// Render (and most PaaS hosts) sit behind a reverse proxy — trust its
// X-Forwarded-For so express-rate-limit identifies clients by real IP.
app.set('trust proxy', 1);

// ── CORS ───────────────────────────────────────────────────────────────────────
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    const allowed = (process.env.CORS_ORIGINS || '')
      .split(',').map(o => o.trim()).filter(Boolean);
    if (allowed.length === 0 || allowed.includes('*') || allowed.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin "${origin}" not permitted`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  credentials: true,
}));

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());

// ── Redirect to setup on first run ────────────────────────────────────────────
app.use((req, res, next) => {
  const isApiOrAsset = req.path.startsWith('/api/') ||
                       req.path.startsWith('/widget/') ||
                       req.path.startsWith('/demo/') ||
                       req.path.startsWith('/setup') ||
                       req.path.startsWith('/dashboard') ||
                       req.path === '/health';

  if (!isApiOrAsset && !isSetupComplete()) {
    return res.redirect('/setup');
  }
  next();
});

// ── Static files ───────────────────────────────────────────────────────────────
app.use('/widget', express.static(path.join(__dirname, '..', 'widget', 'dist')));
app.use('/demo',   express.static(path.join(__dirname, '..', 'demo')));

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use('/api/enquiry',      enquiryRouter);
app.use('/api/setup',        setupRouter);
app.use('/setup',            setupRouter);
app.use('/dashboard',        dashboardRouter);
app.use('/api/dashboard',    dashboardRouter);

// Root — redirect to dashboard if set up, otherwise setup
app.get('/', (req, res) => {
  res.redirect(isSetupComplete() ? '/dashboard' : '/setup');
});

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok', setup: isSetupComplete(), ts: new Date().toISOString() }));

// ── 404 ────────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[server]', err.message);
  if (err.message && err.message.startsWith('CORS:')) {
    return res.status(403).json({ success: false, error: err.message });
  }
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.listen(PORT, () => {
  const cfg = getConfig();
  console.log(`\n  EnquiryWidget`);
  console.log(`  ──────────────────────────────────`);
  console.log(`  Server:    http://localhost:${PORT}`);
  if (!isSetupComplete()) {
    console.log(`\n  ⚙️  First run — open the link above to get started.\n`);
  } else {
    console.log(`  Dashboard: http://localhost:${PORT}/dashboard`);
    console.log(`  Setup:     http://localhost:${PORT}/setup`);
    console.log(`  API:       http://localhost:${PORT}/api/enquiry`);
    console.log(`  AI:        ${cfg.aiProvider || 'smart-template'}\n`);
  }
});
