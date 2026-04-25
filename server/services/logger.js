const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, '..', 'submissions.json');

function ensureLogFile() {
  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function logSubmission(data) {
  try {
    ensureLogFile();
    const raw = fs.readFileSync(LOG_FILE, 'utf8');
    const submissions = JSON.parse(raw);

    submissions.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      receivedAt: new Date().toISOString(),
      ...data,
    });

    fs.writeFileSync(LOG_FILE, JSON.stringify(submissions, null, 2), 'utf8');
  } catch (err) {
    // Logging must never crash the request — just warn
    console.warn('[logger] Failed to write submission log:', err.message);
  }
}

module.exports = { logSubmission };
