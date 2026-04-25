const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'config.json');

const DEFAULTS = {
  businessName: '',
  businessEmail: '',
  businessPhone: '',
  businessWebsite: '',
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPass: '',
  aiProvider: 'smart-template',
  aiApiKey: '',
  aiModel: '',
  aiBaseUrl: '',
  dashboardPin: '',
  setupComplete: false,
};

function getConfig() {
  let stored = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      stored = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (e) {
    console.warn('[config] Could not read config.json:', e.message);
  }

  // Env vars override stored config (for advanced/deployment users)
  const env = {};
  const map = {
    BUSINESS_NAME:    'businessName',
    BUSINESS_EMAIL:   'businessEmail',
    BUSINESS_PHONE:   'businessPhone',
    BUSINESS_WEBSITE: 'businessWebsite',
    SMTP_HOST:        'smtpHost',
    SMTP_PORT:        'smtpPort',
    SMTP_SECURE:      'smtpSecure',
    SMTP_USER:        'smtpUser',
    SMTP_PASS:        'smtpPass',
    AI_PROVIDER:      'aiProvider',
    AI_API_KEY:       'aiApiKey',
    AI_MODEL:         'aiModel',
    AI_BASE_URL:      'aiBaseUrl',
    DASHBOARD_PIN:    'dashboardPin',
  };

  Object.entries(map).forEach(([envKey, cfgKey]) => {
    if (process.env[envKey] !== undefined) {
      let val = process.env[envKey];
      if (cfgKey === 'smtpPort') val = parseInt(val, 10);
      if (cfgKey === 'smtpSecure') val = val === 'true';
      env[cfgKey] = val;
    }
  });

  return { ...DEFAULTS, ...stored, ...env };
}

function saveConfig(updates) {
  let current = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      current = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (e) { /* start fresh */ }

  const updated = { ...current, ...updates };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf8');
  return updated;
}

function isSetupComplete() {
  const cfg = getConfig();
  return !!(cfg.setupComplete && cfg.businessName && cfg.businessEmail);
}

module.exports = { getConfig, saveConfig, isSetupComplete };
