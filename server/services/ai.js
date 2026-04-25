/**
 * Provider-agnostic AI service.
 *
 * Configure via .env:
 *   AI_PROVIDER=groq        (recommended — free, no credit card)
 *   AI_PROVIDER=ollama      (fully offline and free)
 *   AI_PROVIDER=openai      (paid, if you already have a key)
 *   AI_PROVIDER=none        (skip AI entirely — use fallback email templates)
 *
 * Groq:  https://console.groq.com — free tier, no credit card needed
 * Ollama: https://ollama.com — run AI locally for free
 */

// Uses Node 18+ built-in fetch — no extra dependency needed.

const PROVIDERS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.1-8b-instant',
    requiresKey: true,
  },
  ollama: {
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    requiresKey: false,
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
  },
  // Legacy Anthropic support — kept for users who already have a key
  anthropic: {
    baseUrl: null, // handled separately
    defaultModel: 'claude-haiku-4-5-20251001',
    requiresKey: true,
  },
};

function getProviderConfig() {
  const providerName = (process.env.AI_PROVIDER || 'groq').toLowerCase();
  const provider = PROVIDERS[providerName];
  if (!provider) {
    throw new Error(`Unknown AI_PROVIDER "${providerName}". Supported: groq, ollama, openai, anthropic, none`);
  }
  return { name: providerName, ...provider };
}

/**
 * Call an OpenAI-compatible chat completions endpoint.
 * Used for Groq, Ollama, OpenAI, and any compatible provider.
 */
async function callOpenAICompatible(baseUrl, model, apiKey, messages) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 1024,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const err = await response.text().catch(() => 'unknown error');
    throw new Error(`AI provider returned ${response.status}: ${err.slice(0, 200)}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Call the Anthropic Messages API directly (no SDK dependency).
 */
async function callAnthropic(model, apiKey, prompt) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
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

  if (!response.ok) {
    const err = await response.text().catch(() => 'unknown error');
    throw new Error(`Anthropic API returned ${response.status}: ${err.slice(0, 200)}`);
  }

  const data = await response.json();
  return data.content?.[0]?.text || '';
}

function buildPrompt(submission) {
  const {
    name, email, phone, eventType, preferredDate,
    guestCount, budgetRange, message, referralSource,
  } = submission;

  const businessName = process.env.BUSINESS_NAME || 'our team';

  const detailLines = [
    `Name: ${name}`,
    `Email: ${email}`,
    phone             ? `Phone: ${phone}`                    : null,
    eventType         ? `Event Type: ${eventType}`           : null,
    preferredDate     ? `Preferred Date: ${preferredDate}`   : 'Preferred Date: Not specified yet',
    guestCount        ? `Number of Guests: ${guestCount}`    : null,
    budgetRange       ? `Budget Range: ${budgetRange}`        : null,
    `Message: ${message}`,
    referralSource    ? `How they heard about us: ${referralSource}` : null,
  ].filter(Boolean).join('\n');

  return `You are helping "${businessName}", an event coordination business, handle an incoming enquiry.

Enquiry details:
${detailLines}

Produce two outputs separated by XML tags:

<client_reply>
Write a warm, personalised email reply to ${name} confirming their enquiry was received.
- Reference their specific event details naturally.
- Ask 2-3 relevant clarifying follow-up questions based on what they described.
- Let them know someone will be in touch within 24 hours (business days).
- Tone: warm, professional, human. NOT a generic auto-response.
- Do NOT include subject line, salutation, or sign-off — those are added by the template.
- 3-4 paragraphs only.
</client_reply>

<owner_briefing>
Write a concise internal briefing for the business owner.
Sections: "Summary" (1-2 sentences), "Flags" (notable issues — tight timeline, budget concerns, etc.), "Talking Points" (2-3 suggested questions for the follow-up call).
Be direct — this is an internal note, not customer-facing.
</owner_briefing>`;
}

function parseAIResponse(text) {
  const clientMatch = text.match(/<client_reply>([\s\S]*?)<\/client_reply>/);
  const ownerMatch  = text.match(/<owner_briefing>([\s\S]*?)<\/owner_briefing>/);
  if (!clientMatch || !ownerMatch) {
    throw new Error('AI response missing expected XML tags');
  }
  return {
    clientReply:   clientMatch[1].trim(),
    ownerBriefing: ownerMatch[1].trim(),
  };
}

/**
 * Generate both the personalised client reply and the owner briefing.
 * Returns { clientReply, ownerBriefing } or throws on hard failure.
 * Caller is responsible for catching and falling back to template emails.
 */
async function generateEnquiryContent(submission) {
  const provider = getProviderConfig();

  if (provider.name === 'none') {
    throw new Error('AI_PROVIDER=none — skipping AI generation');
  }

  const apiKey = process.env.AI_API_KEY || null;
  const model  = process.env.AI_MODEL || provider.defaultModel;
  const prompt = buildPrompt(submission);

  let responseText;

  if (provider.name === 'anthropic') {
    if (!apiKey) throw new Error('AI_API_KEY is required for the Anthropic provider');
    responseText = await callAnthropic(model, apiKey, prompt);
  } else {
    const baseUrl = process.env.AI_BASE_URL || provider.baseUrl;
    if (provider.requiresKey && !apiKey) {
      throw new Error(`AI_API_KEY is required for provider "${provider.name}"`);
    }
    responseText = await callOpenAICompatible(
      baseUrl,
      model,
      apiKey,
      [{ role: 'user', content: prompt }]
    );
  }

  return parseAIResponse(responseText);
}

module.exports = { generateEnquiryContent };
