const express = require('express');
const crypto  = require('crypto');
const { getConfig } = require('../config');
const { getSubmissions, markRead } = require('../services/logger');
const { groupSubmissions } = require('../services/grouping');

const router = express.Router();

const SESSION_COOKIE = 'eq_dash';
const SESSION_MAX_AGE = 8 * 60 * 60 * 1000; // 8 hours

function makeToken(pin) {
  return crypto.createHmac('sha256', pin + process.env.SESSION_SECRET || 'eq-secret')
    .update(Date.now().toString())
    .digest('hex');
}

function isPinRequired() {
  return !!(getConfig().dashboardPin);
}

function isAuthenticated(req) {
  if (!isPinRequired()) return true;
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  return !!(token && req.session_tokens && req.session_tokens.has(token));
}

// In-memory token store — survives restarts as long as server is up
// (if server restarts, user just needs to re-enter PIN)
const validTokens = new Set();

// ── GET /dashboard ─────────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  if (isPinRequired() && !validTokens.has(token)) {
    return res.redirect('/dashboard/login');
  }
  res.sendFile('dashboard.html', { root: require('path').join(__dirname, '..', 'public') });
});

// ── GET /dashboard/login ───────────────────────────────────────────────────────
router.get('/login', (req, res) => {
  if (!isPinRequired()) return res.redirect('/dashboard');
  res.sendFile('dashboard-login.html', { root: require('path').join(__dirname, '..', 'public') });
});

// ── POST /dashboard/login ──────────────────────────────────────────────────────
router.post('/login', express.urlencoded({ extended: false }), (req, res) => {
  const pin = getConfig().dashboardPin;
  if (!pin || req.body.pin === pin) {
    const token = makeToken(pin || 'open');
    validTokens.add(token);
    res.cookie(SESSION_COOKIE, token, { maxAge: SESSION_MAX_AGE, httpOnly: true, sameSite: 'lax' });
    return res.redirect('/dashboard');
  }
  res.redirect('/dashboard/login?error=1');
});

// ── GET /api/dashboard/submissions ────────────────────────────────────────────
router.get('/api/submissions', (req, res) => {
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  if (isPinRequired() && !validTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorised' });
  }
  const limit  = Math.min(parseInt(req.query.limit  || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  res.json(getSubmissions({ limit, offset }));
});

// ── GET /api/dashboard/groups ──────────────────────────────────────────────────
router.get('/api/groups', async (req, res) => {
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  if (isPinRequired() && !validTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorised' });
  }
  const { items } = getSubmissions({ limit: 500, offset: 0 });
  try {
    const result = await groupSubmissions(items);
    res.json(result);
  } catch (err) {
    console.error('[dashboard] Grouping failed:', err.message);
    res.status(500).json({ error: 'Grouping failed' });
  }
});

// ── POST /api/dashboard/read/:id ──────────────────────────────────────────────
router.post('/api/read/:id', (req, res) => {
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  if (isPinRequired() && !validTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorised' });
  }
  const ok = markRead(req.params.id);
  res.json({ success: ok });
});

module.exports = router;
