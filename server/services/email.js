const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

function loadTemplate(name) {
  return fs.readFileSync(path.join(__dirname, '..', 'templates', name), 'utf8');
}

/** Replace {{TOKEN}} placeholders in a template string */
function fill(template, tokens) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    key in tokens ? String(tokens[key]) : ''
  );
}

/** Convert a plain paragraph string (newlines preserved) to HTML <p> tags */
function paragraphsToHtml(text) {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#2C2C2C;">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Build a detail row for client-email table */
function clientDetailRow(label, value) {
  return `
  <tr>
    <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#9B9590;width:140px;vertical-align:top;">${label}</td>
    <td style="padding:6px 0 6px 12px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1A1A1A;vertical-align:top;">${value}</td>
  </tr>`;
}

/** Build a detail row for owner-email table */
function ownerDetailRow(label, value, shade) {
  const bg = shade ? '#FAFAF7' : '#FFFFFF';
  return `
  <tr style="background-color:${bg};">
    <td style="padding:10px 14px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#9B9590;width:160px;border-bottom:1px solid #E8E5E0;vertical-align:top;">${label}</td>
    <td style="padding:10px 14px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1A1A1A;border-bottom:1px solid #E8E5E0;vertical-align:top;">${value}</td>
  </tr>`;
}

function buildClientDetailRows(submission) {
  const rows = [];
  const s = submission;
  rows.push(clientDetailRow('Event', s.eventType || 'Not specified'));
  rows.push(clientDetailRow('Preferred Date', s.preferredDate || 'Not specified yet'));
  if (s.guestCount) rows.push(clientDetailRow('Guests', s.guestCount));
  if (s.budgetRange) rows.push(clientDetailRow('Budget', s.budgetRange));
  rows.push(clientDetailRow('Your Message', s.message));
  return rows.join('');
}

function buildOwnerDetailRows(submission) {
  const rows = [];
  const s = submission;
  let i = 0;
  const add = (label, value) => {
    if (value) { rows.push(ownerDetailRow(label, value, i++ % 2 === 0)); }
  };
  add('Name', s.name);
  add('Email', `<a href="mailto:${s.email}" style="color:#C4652E;">${s.email}</a>`);
  add('Phone', s.phone);
  add('Event Type', s.eventType);
  add('Preferred Date', s.preferredDate || 'Not specified yet');
  add('Guest Count', s.guestCount);
  add('Budget Range', s.budgetRange);
  add('Message', s.message);
  add('How They Found Us', s.referralSource);
  return rows.join('');
}

function fallbackClientMessage(submission) {
  return paragraphsToHtml(
    `Thank you so much for reaching out! We've received your enquiry and are excited to learn more about your ${submission.eventType || 'event'}.\n\nOur team will review your details and be in touch within 24 hours (Monday to Friday) to discuss how we can help make your event truly special.\n\nIn the meantime, if you have any urgent questions you're very welcome to contact us directly.`
  );
}

function fallbackOwnerBriefing(submission) {
  return `New enquiry from ${submission.name} regarding a ${submission.eventType || 'general'} event.\nDate: ${submission.preferredDate || 'Not specified'} | Guests: ${submission.guestCount || 'Unknown'} | Budget: ${submission.budgetRange || 'Unknown'}\n\nNo AI briefing available — please review the details above.`;
}

async function sendClientEmail(submission, aiClientReply) {
  const template = loadTemplate('client-email.html');
  const businessName = process.env.BUSINESS_NAME || 'Us';

  const messageHtml = aiClientReply
    ? paragraphsToHtml(aiClientReply)
    : fallbackClientMessage(submission);

  // Strip {{#if ...}}...{{/if}} blocks — simple handlebars-lite
  let html = template
    .replace(/\{\{#if \w+\}\}[\s\S]*?\{\{\/if\}\}/g, (block) => {
      const keyMatch = block.match(/\{\{#if (\w+)\}\}/);
      if (!keyMatch) return '';
      const key = keyMatch[1].toLowerCase().replace('business_', '');
      const value = process.env[`BUSINESS_${key.toUpperCase()}`];
      if (!value) return '';
      return block.replace(/\{\{#if \w+\}\}/, '').replace(/\{\{\/if\}\}/, '');
    });

  html = fill(html, {
    SUBJECT: `We've received your enquiry — ${businessName}`,
    BUSINESS_NAME: businessName,
    NAME: submission.name,
    AI_MESSAGE: messageHtml,
    DETAIL_ROWS: buildClientDetailRows(submission),
    BUSINESS_PHONE: process.env.BUSINESS_PHONE || '',
    BUSINESS_EMAIL: process.env.BUSINESS_EMAIL || '',
    BUSINESS_WEBSITE: process.env.BUSINESS_WEBSITE || '',
  });

  await getTransporter().sendMail({
    from: `"${businessName}" <${process.env.SMTP_USER}>`,
    to: submission.email,
    replyTo: process.env.BUSINESS_EMAIL || process.env.SMTP_USER,
    subject: `We've received your enquiry — ${businessName}`,
    html,
  });
}

async function sendOwnerEmail(submission, aiOwnerBriefing) {
  const template = loadTemplate('owner-email.html');
  const businessName = process.env.BUSINESS_NAME || 'Your Business';
  const ownerEmail = process.env.BUSINESS_EMAIL || process.env.SMTP_USER;

  const briefingText = aiOwnerBriefing || fallbackOwnerBriefing(submission);

  const html = fill(template, {
    EVENT_TYPE: submission.eventType || 'Enquiry',
    NAME: submission.name,
    RECEIVED_AT: new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }),
    DETAIL_ROWS: buildOwnerDetailRows(submission),
    AI_BRIEFING: briefingText,
    ENQUIRER_EMAIL: submission.email,
    BUSINESS_EMAIL: ownerEmail,
    BUSINESS_NAME: businessName,
  });

  await getTransporter().sendMail({
    from: `"${businessName} Enquiries" <${process.env.SMTP_USER}>`,
    to: ownerEmail,
    replyTo: submission.email,
    subject: `New Enquiry: ${submission.eventType || 'Event'} — ${submission.name}`,
    html,
  });
}

module.exports = { sendClientEmail, sendOwnerEmail };
