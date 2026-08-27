// AI service — provider-agnostic, handles both structured widget submissions
// and generic bridge submissions (any form, any field names).

const { getConfig } = require('../config');
const { generateClientReply, generateOwnerBriefing } = require('./templates');

// ── OpenAI-compatible ──────────────────────────────────────────────────────────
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

// ── Anthropic ──────────────────────────────────────────────────────────────────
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
function buildPrompt(fields, meta) {
  const config = getConfig();
  const businessName = config.businessName || 'our team';
  const { email, name, structured } = meta || {};

  // Format fields for the prompt — skip internal keys and empty values
  const fieldLines = Object.entries(fields)
    .filter(([k, v]) => !k.startsWith('_') && v && String(v).trim())
    .map(([k, v]) => `  ${k}: ${v}`)
    .join('\n');

  const context = structured
    ? `This is an event booking / enquiry form.`
    : `This could be any kind of form — the AI should infer the purpose from the field names and values.`;

  return `You are helping "${businessName}" respond to a web form submission. ${context}

All submitted fields:
${fieldLines}

The person's email address is: ${email || 'unknown'}
${name ? `Their name appears to be: ${name}` : ''}

Produce two outputs inside XML tags:

<client_reply>
A warm, personalised email reply body confirming their submission was received.
- Infer what this form is about from the field names and values, and write accordingly.
- Reference their specific details naturally — don't just list them back.
- Ask 1-2 genuinely relevant follow-up questions based on what they shared.
- Mention someone will be in touch within 24 hours.
- Tone: human, warm, professional. No subject line, salutation, or sign-off.
- 3-4 short paragraphs.
</client_reply>

<owner_briefing>
Internal briefing for the business owner. Format it EXACTLY like this, plain text (no markdown symbols other than the dashes shown):

Summary
One to two sentences on what this person wants.

Flags
- Anything notable (urgency, missing info, unusual requests) as short bullet lines. Omit this section if there's nothing notable.

Talking Points
- 2-3 short bullet lines, each a question or topic for the follow-up call.

Be direct — this is an internal note. Keep each bullet to one short line.
</owner_briefing>`;
}

function parseXML(text) {
  const clientMatch = text.match(/<client_reply>([\s\S]*?)<\/client_reply>/);
  const ownerMatch  = text.match(/<owner_briefing>([\s\S]*?)<\/owner_briefing>/);
  if (!clientMatch || !ownerMatch) throw new Error('AI response missing XML tags');
  return { clientReply: clientMatch[1].trim(), ownerBriefing: ownerMatch[1].trim() };
}

// ── Main export ────────────────────────────────────────────────────────────────
// fields: the full field map (any shape)
// meta:   { email, name, structured } — detected by the route
async function generateEnquiryContent(fields, meta) {
  const config   = getConfig();
  const provider = (config.aiProvider || 'smart-template').toLowerCase();

  if (provider === 'smart-template' || provider === 'none') {
    return {
      clientReply:   generateClientReply(fields, meta),
      ownerBriefing: generateOwnerBriefing(fields, meta),
      source: 'template',
    };
  }

  const apiKey = config.aiApiKey || null;
  const prompt = buildPrompt(fields, meta);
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
    console.warn(`[ai] Unknown provider "${provider}", using smart templates`);
    return {
      clientReply:   generateClientReply(fields, meta),
      ownerBriefing: generateOwnerBriefing(fields, meta),
      source: 'template',
    };
  }

  return { ...parseXML(text), source: provider };
}

// Check Ollama availability — used by setup wizard
async function checkOllama(baseUrl) {
  try {
    const res = await fetch(`${baseUrl || 'http://localhost:11434'}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { running: false };
    const data = await res.json();
    return { running: true, models: (data.models || []).map(m => m.name) };
  } catch (e) {
    return { running: false };
  }
}

module.exports = { generateEnquiryContent, checkOllama };
