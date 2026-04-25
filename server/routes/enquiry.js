const express = require('express');
const rateLimit = require('express-rate-limit');
const { generateEnquiryContent } = require('../services/ai');
const { sendClientEmail, sendOwnerEmail } = require('../services/email');
const { logSubmission } = require('../services/logger');

const router = express.Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many submissions from this IP. Please try again in 15 minutes.' },
});

// ── Field detection helpers ────────────────────────────────────────────────────
const EMAIL_NAME  = /email|e[-_]?mail/i;
const NAME_FIELD  = /^(name|full[-_]?name|your[-_]?name|fullname|first[-_]?name|firstname|customer[-_]?name)$/i;
const EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function detectEmail(fields) {
  const keys = Object.keys(fields);
  for (const k of keys) {
    if (EMAIL_NAME.test(k) && EMAIL_VALUE.test(fields[k])) return fields[k];
  }
  // Fallback: scan values
  for (const k of keys) {
    if (EMAIL_VALUE.test(String(fields[k] || ''))) return fields[k];
  }
  return null;
}

function detectName(fields) {
  const keys = Object.keys(fields);
  for (const k of keys) {
    if (NAME_FIELD.test(k)) return fields[k];
  }
  return null;
}

/**
 * Normalise the incoming request body into a consistent shape.
 *
 * Two modes:
 *   1. Generic  — body has _fields (from the universal form bridge)
 *   2. Structured — body has known fields (from the drop-in widget)
 *
 * Always returns { email, name, allFields, structured }
 */
function normaliseBody(body) {
  if (body && body._fields && typeof body._fields === 'object') {
    // Generic mode — bridge collected all fields as-is
    const fields = {};
    Object.entries(body._fields).forEach(([k, v]) => {
      if (v && typeof v === 'string') fields[k] = v.trim();
    });

    const email = (body._email && EMAIL_VALUE.test(body._email.trim()))
      ? body._email.trim()
      : detectEmail(fields);

    return {
      email,
      name:       detectName(fields) || null,
      allFields:  fields,
      structured: false,
    };
  }

  // Structured mode — widget sent known field names
  const structured = {
    name:           (body.name           || '').trim() || null,
    email:          (body.email          || '').trim() || null,
    phone:          (body.phone          || '').trim() || null,
    eventType:      (body.eventType      || '').trim() || null,
    preferredDate:  (body.preferredDate  || '').trim() || null,
    guestCount:     (body.guestCount     || '').trim() || null,
    budgetRange:    (body.budgetRange     || '').trim() || null,
    message:        (body.message        || '').trim() || null,
    referralSource: (body.referralSource || '').trim() || null,
  };

  return {
    email:     structured.email,
    name:      structured.name,
    allFields: structured,
    structured: true,
  };
}

function validateNormalised({ email, allFields, structured }) {
  const errors = [];

  if (!email || !EMAIL_VALUE.test(email)) {
    errors.push({ field: 'email', message: 'A valid email address is required so we can reply to you.' });
  }

  if (structured) {
    if (!allFields.name) {
      errors.push({ field: 'name', message: 'Name is required.' });
    }
    if (!allFields.message || allFields.message.length < 10) {
      errors.push({ field: 'message', message: 'Please describe your event in at least a few words.' });
    }
    if (allFields.message && allFields.message.length > 3000) {
      errors.push({ field: 'message', message: 'Message must be under 3000 characters.' });
    }
  } else {
    // Generic mode: just need at least a couple of fields beyond the email
    const meaningfulCount = Object.values(allFields).filter(v => v && v.length > 1).length;
    if (meaningfulCount < 1) {
      errors.push({ field: '_fields', message: 'Please fill in at least one field before submitting.' });
    }
  }

  return errors;
}

// ── POST /api/enquiry ──────────────────────────────────────────────────────────
router.post('/', limiter, async (req, res) => {
  const normalised = normaliseBody(req.body);
  const errors     = validateNormalised(normalised);

  if (errors.length) {
    return res.status(422).json({ success: false, errors });
  }

  const { email, name, allFields, structured } = normalised;

  // 1. Log — always
  logSubmission({ ...allFields, email, _mode: structured ? 'widget' : 'bridge' });

  // 2. AI content
  let aiContent = null;
  try {
    aiContent = await generateEnquiryContent(allFields, { email, name, structured });
  } catch (err) {
    console.warn('[enquiry] AI failed, using fallback:', err.message);
  }

  // 3. Emails — failures are non-fatal
  try {
    await sendClientEmail({ ...allFields, email, name }, aiContent?.clientReply);
  } catch (err) {
    console.error('[enquiry] Client email failed:', err.message);
  }

  try {
    await sendOwnerEmail({ ...allFields, email, name }, aiContent?.ownerBriefing);
  } catch (err) {
    console.error('[enquiry] Owner email failed:', err.message);
  }

  return res.status(200).json({ success: true, aiGenerated: aiContent !== null });
});

module.exports = router;
