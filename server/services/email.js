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

function isSmtpConfigured() {
  const c = getConfig();
  return !!(c.smtpHost && c.smtpUser && c.smtpPass);
}

function getTransporter() {
  const c = getConfig();
  return nodemailer.createTransport({
    host: c.smtpHost,
    port: c.smtpPort || 587,
    secure: c.smtpSecure || false,
    auth: { user: c.smtpUser, pass: c.smtpPass },
  });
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

// Log email to console when SMTP is not configured
function logEmailToConsole(to, subject, body) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`📧 EMAIL (SMTP not configured — not sent)`);
  console.log(`   To:      ${to}`);
  console.log(`   Subject: ${subject}`);
  console.log('───────────────────────────────────────────');
  console.log(body.replace(/<[^>]+>/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 500));
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

async function sendClientEmail(submission, aiClientReply) {
  const config = getConfig();
  const businessName = config.businessName || 'Us';
  const subject = `We've received your enquiry — ${businessName}`;
  const messageHtml = aiClientReply ? paragraphsToHtml(aiClientReply) : paragraphsToHtml(
    `Thank you for reaching out! We've received your enquiry about your ${submission.eventType || 'event'} and will be in touch within 24 hours (Monday to Friday).`
  );

  let html = loadTemplate('client-email.html')
    .replace(/\{\{#if \w+\}\}[\s\S]*?\{\{\/if\}\}/g, block => {
      const key = (block.match(/\{\{#if (\w+)\}\}/) || [])[1];
      if (!key) return '';
      const envKey = key.toLowerCase().replace('business_', '');
      const val = config[`business${envKey.charAt(0).toUpperCase() + envKey.slice(1)}`];
      return val ? block.replace(/\{\{#if \w+\}\}/, '').replace(/\{\{\/if\}\}/, '') : '';
    });

  html = fill(html, {
    SUBJECT: subject,
    BUSINESS_NAME: businessName,
    NAME: submission.name,
    AI_MESSAGE: messageHtml,
    DETAIL_ROWS: buildClientDetailRows(submission),
    BUSINESS_PHONE: config.businessPhone || '',
    BUSINESS_EMAIL: config.businessEmail || '',
    BUSINESS_WEBSITE: config.businessWebsite || '',
  });

  if (!isSmtpConfigured()) {
    logEmailToConsole(submission.email, subject, html);
    return;
  }

  await getTransporter().sendMail({
    from: `"${businessName}" <${config.smtpUser}>`,
    to: submission.email,
    replyTo: config.businessEmail || config.smtpUser,
    subject,
    html,
  });
}

async function sendOwnerEmail(submission, aiOwnerBriefing) {
  const config = getConfig();
  const businessName = config.businessName || 'Your Business';
  const ownerEmail   = config.businessEmail || config.smtpUser;
  if (!ownerEmail) return; // nowhere to send it

  const subject = `New Enquiry: ${submission.eventType || 'Event'} — ${submission.name}`;
  const fallbackBriefing = `New enquiry from ${submission.name}.\nDate: ${submission.preferredDate || 'TBD'} | Guests: ${submission.guestCount || '?'} | Budget: ${submission.budgetRange || '?'}`;

  const html = fill(loadTemplate('owner-email.html'), {
    EVENT_TYPE:     submission.eventType || 'Enquiry',
    NAME:           submission.name,
    RECEIVED_AT:    new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }),
    DETAIL_ROWS:    buildOwnerDetailRows(submission),
    AI_BRIEFING:    aiOwnerBriefing || fallbackBriefing,
    ENQUIRER_EMAIL: submission.email,
    BUSINESS_EMAIL: ownerEmail,
    BUSINESS_NAME:  businessName,
  });

  if (!isSmtpConfigured()) {
    logEmailToConsole(ownerEmail, subject, html);
    return;
  }

  await getTransporter().sendMail({
    from: `"${businessName} Enquiries" <${config.smtpUser}>`,
    to: ownerEmail,
    replyTo: submission.email,
    subject,
    html,
  });
}

module.exports = { sendClientEmail, sendOwnerEmail, isSmtpConfigured };
