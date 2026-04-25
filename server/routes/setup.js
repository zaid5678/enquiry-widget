const express = require('express');
const { body, validationResult } = require('express-validator');
const { getConfig, saveConfig } = require('../config');
const { checkOllama } = require('../services/ai');

const router = express.Router();

// GET /setup — serve the setup wizard page
router.get('/', (req, res) => {
  res.sendFile('setup.html', { root: require('path').join(__dirname, '..', 'public') });
});

// GET /api/setup/config — return current (safe) config for the wizard to pre-fill
router.get('/config', (req, res) => {
  const c = getConfig();
  res.json({
    businessName:    c.businessName,
    businessEmail:   c.businessEmail,
    businessPhone:   c.businessPhone,
    businessWebsite: c.businessWebsite,
    smtpHost:        c.smtpHost,
    smtpPort:        c.smtpPort,
    smtpSecure:      c.smtpSecure,
    smtpUser:        c.smtpUser,
    smtpPassSet:     !!(c.smtpPass),   // never expose the password itself
    aiProvider:      c.aiProvider || 'smart-template',
    aiModel:         c.aiModel,
    aiBaseUrl:       c.aiBaseUrl,
    aiApiKeySet:     !!(c.aiApiKey),
    dashboardPinSet: !!(c.dashboardPin),
    setupComplete:   c.setupComplete,
  });
});

// GET /api/setup/ollama — check if Ollama is reachable
router.get('/ollama', async (req, res) => {
  const baseUrl = req.query.url || undefined;
  const result = await checkOllama(baseUrl);
  res.json(result);
});

// POST /api/setup — save configuration
router.post('/',
  [
    body('businessName').trim().notEmpty().withMessage('Business name is required.'),
    body('businessEmail').trim().isEmail().withMessage('A valid business email is required.'),
    body('businessPhone').optional({ checkFalsy: true }).trim(),
    body('businessWebsite').optional({ checkFalsy: true }).trim(),
    body('smtpHost').optional({ checkFalsy: true }).trim(),
    body('smtpPort').optional({ checkFalsy: true }).isInt({ min: 1, max: 65535 }),
    body('smtpUser').optional({ checkFalsy: true }).trim(),
    body('aiProvider').optional({ checkFalsy: true }).trim(),
    body('aiModel').optional({ checkFalsy: true }).trim(),
    body('aiBaseUrl').optional({ checkFalsy: true }).trim(),
    body('dashboardPin').optional({ checkFalsy: true }).trim().isLength({ max: 20 }),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, errors: errors.array() });
    }

    const updates = {
      businessName:    req.body.businessName,
      businessEmail:   req.body.businessEmail,
      businessPhone:   req.body.businessPhone  || '',
      businessWebsite: req.body.businessWebsite || '',
      smtpHost:        req.body.smtpHost   || '',
      smtpPort:        parseInt(req.body.smtpPort || '587', 10),
      smtpSecure:      req.body.smtpSecure === true || req.body.smtpSecure === 'true',
      smtpUser:        req.body.smtpUser   || '',
      aiProvider:      req.body.aiProvider || 'smart-template',
      aiModel:         req.body.aiModel    || '',
      aiBaseUrl:       req.body.aiBaseUrl  || '',
      setupComplete:   true,
    };

    // Only overwrite passwords if a new value was sent
    if (req.body.smtpPass)    updates.smtpPass    = req.body.smtpPass;
    if (req.body.aiApiKey)    updates.aiApiKey    = req.body.aiApiKey;
    if (req.body.dashboardPin !== undefined) updates.dashboardPin = req.body.dashboardPin || '';

    saveConfig(updates);
    res.json({ success: true });
  }
);

module.exports = router;
