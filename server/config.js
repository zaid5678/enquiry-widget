const fs   = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'config.json');

// Running on Render (or any cloud with RENDER=true) means the filesystem
// may be ephemeral — we still read/write config.json but treat env vars
// as the authoritative source so a redeploy never loses settings.
const IS_CLOUD = !!(process.env.RENDER || process.env.RAILWAY || process.env.FLY_APP_NAME || process.env.CLOUD_MODE);

const DEFAULTS = {
  businessName:  '',
  businessEmail: '',
  businessPhone: '',
  businessWebsite: '',
  // Email
  emailProvider: 'none',   // none | resend | smtp
  resendApiKey:  '',
  resendFrom:    '',
  smtpHost:      '',
  smtpPort:      587,
  smtpSecure:    false,
  smtpUser:      '',
  smtpPass:      '',
  // AI
  aiProvider:    'smart-template',
  aiApiKey:      '',
  aiModel:       '',
  aiBaseUrl:     '',
  // Dashboard
  dashboardPin:  '',
  setupComplete: false,
};

// Map of environment variable name → config key
const ENV_MAP = {
  BUSINESS_NAME:    'businessName',
  BUSINESS_EMAIL:   'businessEmail',
  BUSINESS_PHONE:   'businessPhone',
  BUSINESS_WEBSITE: 'businessWebsite',
  EMAIL_PROVIDER:   'emailProvider',
  RESEND_API_KEY:   'resendApiKey',
  RESEND_FROM:      'resendFrom',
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

function readEnvVars() {
  const env = {};
  Object.entries(ENV_MAP).forEach(([envKey, cfgKey]) => {
    if (process.env[envKey] !== undefined) {
      let val = process.env[envKey];
      if (cfgKey === 'smtpPort') val = parseInt(val, 10);
      if (cfgKey === 'smtpSecure') val = val === 'true';
      env[cfgKey] = val;
    }
  });
  return env;
}

function getConfig() {
  let stored = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      stored = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (e) {
    console.warn('[config] Could not read config.json:', e.message);
  }

  const env = readEnvVars();

  // On cloud: env vars always win (survive redeploys)
  // Locally:  config.json wins unless an env var explicitly overrides
  const merged = IS_CLOUD
    ? { ...DEFAULTS, ...stored, ...env }
    : { ...DEFAULTS, ...stored, ...env };

  // Mark setup complete if minimum fields are present via env vars
  if (!merged.setupComplete && merged.businessName && merged.businessEmail) {
    merged.setupComplete = true;
  }

  return merged;
}

function saveConfig(updates) {
  let current = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      current = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (e) { /* start fresh */ }

  const updated = { ...current, ...updates };

  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf8');
  } catch (e) {
    // On read-only filesystems (some cloud environments), log and continue
    console.warn('[config] Could not write config.json — set env vars in your hosting dashboard instead.');
  }

  return updated;
}

function isSetupComplete() {
  const cfg = getConfig();
  return !!(cfg.businessName && cfg.businessEmail);
}

module.exports = { getConfig, saveConfig, isSetupComplete, IS_CLOUD };
