// Smart personalised template engine — zero config, no API key required.
// Generates responses that feel genuinely tailored using the submitted form data.

const { getConfig } = require('../config');

const EVENT_PROFILES = {
  wedding: {
    label: 'Wedding',
    openings: [
      "What an exciting time — congratulations on your upcoming wedding!",
      "A wedding is one of those days everything has to be just right, and we'd be honoured to be part of it.",
      "We'd absolutely love to help make your wedding day everything you've been imagining.",
    ],
    questions: [
      "Do you have a venue confirmed yet, or are you still exploring options? That often shapes a lot of the other decisions.",
      "Are you looking for full event coordination, or more support with specific elements like catering or styling?",
      "Do you have a rough aesthetic in mind — classic and elegant, relaxed and garden-party, or something more eclectic?",
      "Will the ceremony and reception be at the same venue, or are you planning separate locations?",
    ],
    ownerFlags: ["High-value enquiry — establish venue status and full scope early."],
  },
  corporate: {
    label: 'Corporate Event',
    openings: [
      "Corporate events are something we take great pride in getting right — thank you for reaching out.",
      "We love a well-run corporate event, and we'd be delighted to help you pull this one together.",
      "Thank you for getting in touch about your corporate event — we'd love to learn more.",
    ],
    questions: [
      "Will you need AV and presentation equipment, or is this more of a networking and social format?",
      "Are you thinking sit-down dinner, buffet, or canapes and drinks reception?",
      "Is there company branding or a theme you'd like woven through the event design?",
      "How formal is the tone — client entertainment, internal team event, or a product launch?",
    ],
    ownerFlags: ["Ask about company size and whether there's potential for recurring work.", "Check if they need a formal quote/invoice for procurement."],
  },
  birthday: {
    label: 'Birthday Party',
    openings: [
      "A birthday party done properly is one of life's great joys — we'd love to help make this one special.",
      "Birthdays are worth celebrating properly, and we're really glad you got in touch.",
      "How exciting — let's make sure this birthday is one to remember!",
    ],
    questions: [
      "Is there a theme or colour scheme you have in mind, or are you open to suggestions?",
      "Is this a surprise, or is the birthday person involved in the planning?",
      "Are you thinking DJ, live music, or a more relaxed atmosphere?",
      "Is it a milestone birthday (18th, 21st, 30th, 50th)? That usually shapes the scale and style.",
    ],
    ownerFlags: ["Ask which milestone birthday — helps gauge expected scale and tone."],
  },
  anniversary: {
    label: 'Anniversary',
    openings: [
      "An anniversary deserves something truly special — thank you for trusting us with it.",
      "We'd love to help you celebrate this milestone in a really meaningful way.",
      "How lovely — let's make sure your anniversary is everything it should be.",
    ],
    questions: [
      "Is this an intimate gathering for close family and friends, or something larger?",
      "Are there any special surprises or personal touches you'd like us to incorporate?",
      "Do you have a venue style in mind — private dining, outdoor setting, or something more bespoke?",
    ],
    ownerFlags: ["Worth asking which anniversary milestone — often influences level of formality."],
  },
  dining: {
    label: 'Private Dining',
    openings: [
      "Private dining experiences are something we truly love curating — thank you for getting in touch.",
      "A beautifully arranged private dinner is one of our favourite things to put together.",
      "We'd be delighted to help create a really special dining experience for you.",
    ],
    questions: [
      "Do any of your guests have dietary requirements or allergies we should know about early?",
      "Are you interested in a wine or drinks pairing, or would you prefer to keep it simple?",
      "Is there a particular cuisine or menu direction you're drawn to?",
    ],
    ownerFlags: ["Typically smaller but higher value per head — focus on premium, personal service."],
  },
  default: {
    label: 'Event',
    openings: [
      "Thank you so much for getting in touch — we'd love to help bring your event to life.",
      "We're really glad you reached out, and we'd love to learn more about what you're planning.",
      "What an exciting thing to be planning — we'd be delighted to be involved.",
    ],
    questions: [
      "Could you tell us a bit more about the style or atmosphere you're hoping to create?",
      "Do you have a venue in mind, or would you like some recommendations?",
      "Are there specific elements — catering, entertainment, styling — you'd like us to handle?",
    ],
    ownerFlags: ["Event type not specified — gather more details on scope before quoting."],
  },
};

function getProfile(eventType) {
  if (!eventType) return EVENT_PROFILES.default;
  const lower = eventType.toLowerCase();
  if (lower.includes('wedding'))   return EVENT_PROFILES.wedding;
  if (lower.includes('corporate') || lower.includes('business') || lower.includes('launch')) return EVENT_PROFILES.corporate;
  if (lower.includes('birthday'))  return EVENT_PROFILES.birthday;
  if (lower.includes('anniversary')) return EVENT_PROFILES.anniversary;
  if (lower.includes('dining') || lower.includes('dinner')) return EVENT_PROFILES.dining;
  return EVENT_PROFILES.default;
}

function pick(arr, index) {
  return arr[index % arr.length];
}

function firstName(fullName) {
  return (fullName || '').split(' ')[0] || 'there';
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  try {
    return new Date(dateStr).toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });
  } catch (e) { return dateStr; }
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  try {
    return Math.ceil((new Date(dateStr) - Date.now()) / 86400000);
  } catch (e) { return null; }
}

// ── Helpers to pull well-known fields from an arbitrary map ───────────────────
const DATE_KEY    = /date|when|datetime/i;
const GUEST_KEY   = /guest|attendee|people|number|count|how.?many/i;
const BUDGET_KEY  = /budget|price|cost|spend/i;
const MESSAGE_KEY = /message|description|details|notes|enquiry|inquiry|comment|request|tell.?us/i;
const TYPE_KEY    = /type|event|service|occasion|category/i;

function findField(fields, pattern) {
  for (const [k, v] of Object.entries(fields)) {
    if (pattern.test(k) && v) return v;
  }
  return null;
}

function summariseFields(fields) {
  // Returns a human-readable sentence listing notable submitted values
  const skip = /^_|email|e[-_]?mail|name|fullname|firstname/i;
  const bits = Object.entries(fields)
    .filter(([k, v]) => !skip.test(k) && v && String(v).trim().length > 1)
    .slice(0, 5)
    .map(([k, v]) => `${k.replace(/[-_]/g, ' ')}: ${v}`);
  return bits.join(' · ');
}

// ── Exported functions — accept (fields, meta) ─────────────────────────────────
// fields: full field map (any shape)
// meta:   { name, email, structured }

function generateClientReply(fields, meta) {
  meta = meta || {};
  const config       = getConfig();
  const businessName = config.businessName || 'our team';

  // Try to pull known event-specific fields, falling back to generic detection
  const name         = meta.name || findField(fields, /^(name|full.?name|your.?name)$/i) || 'there';
  const eventType    = fields.eventType    || findField(fields, TYPE_KEY);
  const preferredDate = fields.preferredDate || findField(fields, DATE_KEY);
  const guestCount   = fields.guestCount   || findField(fields, GUEST_KEY);
  const budgetRange  = fields.budgetRange  || findField(fields, BUDGET_KEY);

  const profile = getProfile(eventType);
  const opening = pick(profile.openings, (name || '').length);

  // Build detail reference sentence
  const detailBits = [];
  if (eventType)    detailBits.push(`a ${eventType.toLowerCase()}`);
  if (preferredDate) detailBits.push(`on ${formatDate(preferredDate)}`);
  if (guestCount)   detailBits.push(`for ${guestCount} guests`);
  if (budgetRange)  detailBits.push(`with a budget of ${budgetRange}`);

  // For fully generic forms, build a summary from all fields
  if (detailBits.length === 0) {
    const summary = summariseFields(fields);
    if (summary) detailBits.push(summary);
  }

  const detailSentence = detailBits.length > 0
    ? `We've noted everything you've shared — ${detailBits.join(', ')} — and it gives us a really solid starting point.`
    : `We've received everything you've shared and it gives us a great starting point.`;

  const questions = [...profile.questions];
  if (!preferredDate) questions.unshift("Do you have a date in mind, or are you still deciding? Even a rough timeframe helps us plan.");
  if (!guestCount)    questions.push("Do you have a rough idea of numbers? Even a ballpark helps.");
  const [q1, q2] = questions;

  return [
    `${opening} We're really glad you got in touch.`,
    `${detailSentence} Someone from ${businessName} will be in touch within 24 hours (Monday to Friday).`,
    `In the meantime, a couple of things that would help us prepare: ${q1.replace(/\?$/, '')}? Also — ${q2.charAt(0).toLowerCase() + q2.slice(1)}`,
    `No need to reply right away — we'll cover everything when we speak. Looking forward to connecting with you soon.`,
  ].join('\n\n');
}

function generateOwnerBriefing(fields, meta) {
  meta = meta || {};
  const name         = meta.name || findField(fields, /^(name|full.?name)$/i) || 'Unknown';
  const eventType    = fields.eventType    || findField(fields, TYPE_KEY);
  const preferredDate = fields.preferredDate || findField(fields, DATE_KEY);
  const guestCount   = fields.guestCount   || findField(fields, GUEST_KEY);
  const budgetRange  = fields.budgetRange  || findField(fields, BUDGET_KEY);
  const message      = fields.message      || findField(fields, MESSAGE_KEY);

  const profile = getProfile(eventType);
  const days    = daysUntil(preferredDate);
  const lines   = [];

  lines.push('Summary');
  lines.push('───────');
  const parts = [`${name} submitted a form`];
  if (eventType)    parts.push(`re: ${eventType.toLowerCase()}`);
  if (preferredDate) parts.push(`on ${formatDate(preferredDate)}`);
  if (guestCount)   parts.push(`(${guestCount} guests)`);
  if (budgetRange)  parts.push(`budget: ${budgetRange}`);
  lines.push(parts.join(' ') + '.');

  // Include a dump of all fields for the owner
  const allFieldLines = Object.entries(fields)
    .filter(([k, v]) => !k.startsWith('_') && v)
    .map(([k, v]) => `  ${k}: ${v}`);
  if (allFieldLines.length) {
    lines.push('');
    lines.push('All submitted fields:');
    allFieldLines.forEach(l => lines.push(l));
  }

  lines.push('');
  lines.push('Flags');
  lines.push('─────');
  if (days !== null && days < 14)       lines.push(`⚠️  URGENT — date is in ${days} days`);
  else if (days !== null && days < 42)  lines.push(`⏱  Short timeline — ${days} days away`);
  if (!preferredDate)                   lines.push('📅  No date specified');
  if (!guestCount)                      lines.push('👥  Guest count not given');
  if (!budgetRange)                     lines.push('💷  Budget not stated');
  if (guestCount && parseInt(guestCount) > 150) lines.push(`👥  Large group (${guestCount})`);
  if (message && message.length < 40)   lines.push('📝  Very brief message — may need prompting');
  if (!meta.structured)                 lines.push('ℹ️  Submitted via form bridge (custom form)');
  profile.ownerFlags.forEach(f => lines.push(`ℹ️  ${f}`));

  lines.push('');
  lines.push('Talking Points');
  lines.push('──────────────');
  const tps = [...profile.questions];
  if (!preferredDate) tps.unshift('Confirm their preferred date');
  if (!guestCount)    tps.unshift('Get an estimate on numbers');
  tps.slice(0, 3).forEach((tp, i) => lines.push(`${i + 1}. ${tp}`));

  return lines.join('\n');
}

module.exports = { generateClientReply, generateOwnerBriefing };
