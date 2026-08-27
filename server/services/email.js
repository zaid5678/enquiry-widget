const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { getConfig } = require('../config');

function loadTemplate(name) {
  return fs.readFileSync(path.join(__dirname, '..', 'templates', name), 'utf8');
}

function fill(template, tokens) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => key in tokens ? String(tokens[key]) : '');
}

// ── Provider detection ─────────────────────────────────────────────────────────
function getEmailProvider() {
  const c = getConfig();
  const p = (c.emailProvider || process.env.EMAIL_PROVIDER || '').toLowerCase();
  if (p === 'resend' || (c.resendApiKey || process.env.RESEND_API_KEY)) return 'resend';
  if (p === 'smtp' || (c.smtpHost && c.smtpUser && c.smtpPass)) return 'smtp';
  return 'none';
}

function isEmailConfigured() {
  return getEmailProvider() !== 'none';
}

// ── Resend (free tier — resend.com) ────────────────────────────────────────────
async function sendViaResend(to, from, replyTo, subject, html) {
  const c   = getConfig();
  const key = c.resendApiKey || process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY not set');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, reply_to: replyTo, subject, html }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Resend API ${res.status}: ${txt.slice(0, 200)}`);
  }
}

// ── SMTP (Nodemailer) ──────────────────────────────────────────────────────────
function getTransporter() {
  const c = getConfig();
  return nodemailer.createTransport({
    host: c.smtpHost,
    port: c.smtpPort || 587,
    secure: c.smtpSecure || false,
    auth: { user: c.smtpUser, pass: c.smtpPass },
  });
}

// ── Unified send ───────────────────────────────────────────────────────────────
async function sendEmail({ to, from, replyTo, subject, html }) {
  const provider = getEmailProvider();

  if (provider === 'none') {
    logEmailToConsole(to, subject, html);
    return;
  }

  if (provider === 'resend') {
    await sendViaResend(to, from, replyTo, subject, html);
    return;
  }

  // SMTP
  await getTransporter().sendMail({ from, to, replyTo, subject, html });
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Converts the plain-text AI briefing (section headers + "- " bullet lines)
// into readable HTML — real <ul><li> bullets instead of a raw text dump.
function briefingToHtml(text) {
  if (!text) return '';
  const HEADER_RE = /^(Summary|Flags|Talking Points|All Submitted Fields|Key Details|Notes)\s*:?$/i;

  let html = '';
  let listBuffer = [];

  function flushList() {
    if (!listBuffer.length) return;
    html += `<ul style="margin:0 0 14px;padding-left:20px;">` +
      listBuffer.map(li => `<li style="margin-bottom:6px;font-size:14px;line-height:1.6;color:#2C2C2C;">${li}</li>`).join('') +
      `</ul>`;
    listBuffer = [];
  }

  text.split('\n').forEach(raw => {
    const line = raw.trim();
    if (!line || /^[─—=-]{3,}$/.test(line)) return;

    if (HEADER_RE.test(line)) {
      flushList();
      html += `<p style="margin:16px 0 8px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#C4652E;">${esc(line.replace(/:$/, ''))}</p>`;
      return;
    }

    const bulletMatch = line.match(/^[-•]\s+(.*)$/);
    if (bulletMatch) {
      listBuffer.push(esc(bulletMatch[1]));
      return;
    }

    flushList();
    html += `<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#2C2C2C;">${esc(line)}</p>`;
  });

  flushList();
  return html || `<p style="margin:0;font-size:14px;color:#2C2C2C;">${esc(text)}</p>`;
}

function paragraphsToHtml(text) {
  return text
    .split(/\n{2,}/)
    .map(p => `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#2C2C2C;">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function clientDetailRow(label, value) {
  return `<tr>
    <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#9B9590;width:140px;vertical-align:top;">${label}</td>
    <td style="padding:6px 0 6px 12px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1A1A1A;vertical-align:top;">${value}</td>
  </tr>`;
}

function ownerDetailRow(label, value, shade) {
  const bg = shade ? '#FAFAF7' : '#FFFFFF';
  return `<tr style="background-color:${bg};">
    <td style="padding:10px 14px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#9B9590;width:160px;border-bottom:1px solid #E8E5E0;vertical-align:top;">${label}</td>
    <td style="padding:10px 14px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1A1A1A;border-bottom:1px solid #E8E5E0;vertical-align:top;">${value}</td>
  </tr>`;
}

// Internal keys to never display in emails
const SKIP_KEYS = new Set(['_mode', '_email', 'email', 'name']);

function humanLabel(key) {
  return key
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function buildClientDetailRows(s) {
  const rows = [];
  // Always show these first if present
  if (s.eventType)     rows.push(clientDetailRow('Event', s.eventType));
  if (s.preferredDate) rows.push(clientDetailRow('Preferred Date', s.preferredDate));
  else                 rows.push(clientDetailRow('Preferred Date', 'Not specified yet'));
  if (s.guestCount)    rows.push(clientDetailRow('Guests', s.guestCount));
  if (s.budgetRange)   rows.push(clientDetailRow('Budget', s.budgetRange));
  if (s.message)       rows.push(clientDetailRow('Your Message', s.message));

  // For generic bridge submissions, add remaining fields
  const knownKeys = new Set(['eventType','preferredDate','guestCount','budgetRange','message','name','email','phone','referralSource','_mode','_email']);
  Object.entries(s).forEach(([k, v]) => {
    if (!knownKeys.has(k) && v && !k.startsWith('_')) {
      rows.push(clientDetailRow(humanLabel(k), String(v)));
    }
  });

  return rows.join('');
}

function buildOwnerDetailRows(s) {
  const rows = [];
  let i = 0;
  const add = (label, value) => { if (value) rows.push(ownerDetailRow(label, value, i++ % 2 === 0)); };

  // Core fields first
  add('Name', s.name);
  add('Email', s.email ? `<a href="mailto:${s.email}" style="color:#C4652E;">${s.email}</a>` : null);
  add('Phone', s.phone);

  // Known structured fields
  add('Event Type', s.eventType);
  add('Preferred Date', s.preferredDate);
  add('Guest Count', s.guestCount);
  add('Budget Range', s.budgetRange);
  add('Message', s.message);
  add('How They Found Us', s.referralSource);

  // Any extra fields from generic bridge submissions
  const knownKeys = new Set(['name','email','phone','eventType','preferredDate','guestCount','budgetRange','message','referralSource','_mode','_email','read','id','receivedAt']);
  Object.entries(s).forEach(([k, v]) => {
    if (!knownKeys.has(k) && v && !k.startsWith('_')) {
      add(humanLabel(k), String(v));
    }
  });

  return rows.join('');
}

function logEmailToConsole(to, subject, body) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📧 EMAIL (no provider configured — not sent)');
  console.log(`   To:      ${to}`);
  console.log(`   Subject: ${subject}`);
  console.log('───────────────────────────────────────────');
  console.log(body.replace(/<[^>]+>/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 500));
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

async function sendClientEmail(submission, aiClientReply) {
  const config       = getConfig();
  const businessName = config.businessName || 'Us';
  const subject      = `We've received your enquiry — ${businessName}`;
  const messageHtml  = paragraphsToHtml(
    aiClientReply ||
    `Thank you for reaching out! We've received your enquiry and will be in touch within 24 hours (Monday to Friday).`
  );

  let html = loadTemplate('client-email.html')
    .replace(/\{\{#if \w+\}\}[\s\S]*?\{\{\/if\}\}/g, block => {
      const key    = (block.match(/\{\{#if (\w+)\}\}/) || [])[1];
      if (!key) return '';
      const cfgKey = `business${key.toLowerCase().replace('business_', '').replace(/^\w/, c => c.toUpperCase())}`;
      return config[cfgKey]
        ? block.replace(/\{\{#if \w+\}\}/, '').replace(/\{\{\/if\}\}/, '')
        : '';
    });

  html = fill(html, {
    SUBJECT:          subject,
    BUSINESS_NAME:    businessName,
    NAME:             submission.name || 'there',
    AI_MESSAGE:       messageHtml,
    DETAIL_ROWS:      buildClientDetailRows(submission),
    BUSINESS_PHONE:   config.businessPhone   || '',
    BUSINESS_EMAIL:   config.businessEmail   || '',
    BUSINESS_WEBSITE: config.businessWebsite || '',
  });

  const fromAddress = config.resendFrom ||
    `"${businessName}" <${config.smtpUser || config.businessEmail || 'noreply@example.com'}>`;

  await sendEmail({
    to:      submission.email,
    from:    fromAddress,
    replyTo: config.businessEmail || config.smtpUser,
    subject,
    html,
  });
}

async function sendOwnerEmail(submission, aiOwnerBriefing) {
  const config       = getConfig();
  const businessName = config.businessName || 'Your Business';
  const ownerEmail   = config.businessEmail || config.smtpUser;
  if (!ownerEmail) { console.log('[email] No owner email set — skipping owner notification'); return; }

  const subject         = `New Enquiry: ${submission.eventType || 'Form'} — ${submission.name || 'Unknown'}`;
  const fallbackBriefing = `Summary\nNew submission received.\n\nAll Submitted Fields\n` +
    Object.entries(submission).filter(([k, v]) => !k.startsWith('_') && v).map(([k, v]) => `- ${k}: ${v}`).join('\n');

  const html = fill(loadTemplate('owner-email.html'), {
    EVENT_TYPE:     submission.eventType || 'Enquiry',
    NAME:           submission.name      || 'Unknown',
    RECEIVED_AT:    new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }),
    DETAIL_ROWS:    buildOwnerDetailRows(submission),
    AI_BRIEFING:    briefingToHtml(aiOwnerBriefing || fallbackBriefing),
    ENQUIRER_EMAIL: submission.email || '',
    BUSINESS_EMAIL: ownerEmail,
    BUSINESS_NAME:  businessName,
  });

  const fromAddress = config.resendFrom ||
    `"${businessName} Enquiries" <${config.smtpUser || config.businessEmail || 'noreply@example.com'}>`;

  await sendEmail({
    to:      ownerEmail,
    from:    fromAddress,
    replyTo: submission.email || ownerEmail,
    subject,
    html,
  });
}

module.exports = { sendClientEmail, sendOwnerEmail, isEmailConfigured };
