// AI service — provider-agnostic with a zero-config smart-template default.
//
// Providers (set AI_PROVIDER in config or .env):
//   smart-template  — default, zero config, no API key, works immediately
//   ollama          — local AI, completely free and offline (https://ollama.com)
//   groq            — free cloud AI, generous free tier (https://console.groq.com)
//   openai          — paid
//   anthropic       — paid
//
// Uses Node 18+ built-in fetch — no SDK dependency needed.

const { getConfig } = require('../config');
const { generateClientReply, generateOwnerBriefing } = require('./templates');

// ── OpenAI-compatible (Groq, Ollama, OpenAI, etc.) ────────────────────────────
async function callOpenAICompatible(baseUrl, model, apiKey, prompt) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      temperature: 0.7,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`AI provider ${res.status}: ${txt.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ── Anthropic (direct API, no SDK) ────────────────────────────────────────────
async function callAnthropic(model, apiKey, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Anthropic ${res.status}: ${txt.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.content?.[0]?.text || '';
}

// ── Prompt builder ─────────────────────────────────────────────────────────────
function buildPrompt(submission) {
  const config = getConfig();
  const businessName = config.businessName || 'our team';
  const { name, email, phone, eventType, preferredDate, guestCount, budgetRange, message, referralSource } = submission;

  const details = [
    `Name: ${name}`,
    `Email: ${email}`,
    phone         ? `Phone: ${phone}`                    : null,
    eventType     ? `Event Type: ${eventType}`           : null,
    preferredDate ? `Preferred Date: ${preferredDate}`   : 'Preferred Date: Not specified',
    guestCount    ? `Guests: ${guestCount}`              : null,
    budgetRange   ? `Budget: ${budgetRange}`             : null,
    `Message: ${message}`,
    referralSource ? `Referral: ${referralSource}`       : null,
  ].filter(Boolean).join('\n');

  return `You are helping "${businessName}", an event coordination business, respond to an enquiry.

${details}

Produce two outputs inside XML tags:

<client_reply>
A warm, personalised confirmation email body to ${name}. Reference their specific details naturally.
Ask 2 relevant clarifying questions based on what they shared. Mention 24-hour response time.
Tone: human, warm, professional. No subject line, salutation, or sign-off — template adds those.
3-4 short paragraphs only.
</client_reply>

<owner_briefing>
Internal briefing for the business owner. Sections: Summary, Flags (tight timeline, missing info, budget concerns), Talking Points (2-3 questions for the follow-up call). Be direct.
</owner_briefing>`;
}

function parseXML(text) {
  const clientMatch = text.match(/<client_reply>([\s\S]*?)<\/client_reply>/);
  const ownerMatch  = text.match(/<owner_briefing>([\s\S]*?)<\/owner_briefing>/);
  if (!clientMatch || !ownerMatch) throw new Error('AI response missing XML tags');
  return { clientReply: clientMatch[1].trim(), ownerBriefing: ownerMatch[1].trim() };
}

// ── Main export ────────────────────────────────────────────────────────────────
async function generateEnquiryContent(submission) {
  const config = getConfig();
  const provider = (config.aiProvider || 'smart-template').toLowerCase();

  // Zero-config path — smart templates, no network call
  if (provider === 'smart-template' || provider === 'none') {
    return {
      clientReply:   generateClientReply(submission),
      ownerBriefing: generateOwnerBriefing(submission),
      source: 'template',
    };
  }

  const apiKey  = config.aiApiKey  || null;
  const prompt  = buildPrompt(submission);
  let text;

  if (provider === 'ollama') {
    const baseUrl = config.aiBaseUrl || 'http://localhost:11434/v1';
    const model   = config.aiModel   || 'llama3.2';
    text = await callOpenAICompatible(baseUrl, model, null, prompt);

  } else if (provider === 'groq') {
    if (!apiKey) throw new Error('AI_API_KEY required for Groq');
    const model = config.aiModel || 'llama-3.1-8b-instant';
    text = await callOpenAICompatible('https://api.groq.com/openai/v1', model, apiKey, prompt);

  } else if (provider === 'openai') {
    if (!apiKey) throw new Error('AI_API_KEY required for OpenAI');
    const baseUrl = config.aiBaseUrl || 'https://api.openai.com/v1';
    const model   = config.aiModel   || 'gpt-4o-mini';
    text = await callOpenAICompatible(baseUrl, model, apiKey, prompt);

  } else if (provider === 'anthropic') {
    if (!apiKey) throw new Error('AI_API_KEY required for Anthropic');
    const model = config.aiModel || 'claude-haiku-4-5-20251001';
    text = await callAnthropic(model, apiKey, prompt);

  } else {
    // Unknown provider — fall back to templates instead of erroring
    console.warn(`[ai] Unknown provider "${provider}", using smart templates`);
    return {
      clientReply:   generateClientReply(submission),
      ownerBriefing: generateOwnerBriefing(submission),
      source: 'template',
    };
  }

  return { ...parseXML(text), source: provider };
}

// Check if Ollama is reachable — used by the setup wizard
async function checkOllama(baseUrl) {
  try {
    const res = await fetch(`${baseUrl || 'http://localhost:11434'}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { running: false };
    const data = await res.json();
    const models = (data.models || []).map(m => m.name);
    return { running: true, models };
  } catch (e) {
    return { running: false };
  }
}

module.exports = { generateEnquiryContent, checkOllama };
