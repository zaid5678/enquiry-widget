const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, '..', 'submissions.json');

function ensureLogFile() {
  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, '[]', 'utf8');
  }
}

function readAll() {
  ensureLogFile();
  try {
    return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  } catch (e) {
    return [];
  }
}

function writeAll(submissions) {
  fs.writeFileSync(LOG_FILE, JSON.stringify(submissions, null, 2), 'utf8');
}

function logSubmission(data) {
  try {
    const submissions = readAll();
    submissions.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      receivedAt: new Date().toISOString(),
      read: false,
      ...data,
    });
    writeAll(submissions);
  } catch (err) {
    console.warn('[logger] Failed to write submission:', err.message);
  }
}

function markRead(id) {
  try {
    const submissions = readAll();
    const idx = submissions.findIndex(s => s.id === id);
    if (idx !== -1) {
      submissions[idx].read = true;
      writeAll(submissions);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[logger] Failed to mark read:', err.message);
    return false;
  }
}

function getSubmissions({ limit = 100, offset = 0 } = {}) {
  const all = readAll();
  // Newest first
  const sorted = all.slice().reverse();
  return {
    total: all.length,
    unread: all.filter(s => !s.read).length,
    items: sorted.slice(offset, offset + limit),
  };
}

module.exports = { logSubmission, markRead, getSubmissions };
