// Groups submissions by similar interest/intent — even when people phrase
// it differently ("ML project" vs "I want to train a model" vs "AI/ML" tag).
//
// Uses the configured AI provider when available (it actually understands
// meaning, not just keywords). Falls back to a curated keyword-cluster
// matcher when no AI provider is configured, so this still works for free.

const { getConfig } = require('../config');

// Fields that never carry "interest" signal — skip them when building the
// text blob we cluster on.
const NON_INTEREST_KEYS = new Set([
  'name', 'email', 'phone', 'id', 'receivedAt', 'read', '_mode', '_email',
  'preferredDate', 'guestCount', 'budgetRange', 'referralSource', 'dietary',
]);

// Fields most likely to express what someone is interested in / wants to do.
const INTEREST_KEY = /idea|interest|topic|project|track|category|skill|goal|build/i;

function extractInterestText(submission) {
  const entries = Object.entries(submission).filter(([k, v]) => !NON_INTEREST_KEYS.has(k) && v && !k.startsWith('_'));

  // Prefer fields that look like they express interest; fall back to
  // everything else (e.g. eventType, message) if nothing matched.
  const preferred = entries.filter(([k]) => INTEREST_KEY.test(k));
  const rest       = entries.filter(([k]) => !INTEREST_KEY.test(k) && (k === 'message' || k === 'eventType'));
  const chosen     = preferred.length ? preferred : rest;

  return chosen.map(([, v]) => String(v)).join('. ').trim();
}

// ── Keyword fallback clusters ────────────────────────────────────────────────
// Each cluster is a label + a list of keywords/synonyms that signal it.
const KEYWORD_CLUSTERS = [
  { label: 'AI / Machine Learning', keywords: ['ai', 'a.i.', 'ml', 'machine learning', 'artificial intelligence', 'llm', 'gpt', 'neural', 'model', 'chatbot', 'nlp', 'computer vision', 'deep learning', 'openai', 'anthropic', 'claude'] },
  { label: 'Web / App Development', keywords: ['web app', 'website', 'webapp', 'app', 'mobile', 'ios', 'android', 'frontend', 'front-end', 'backend', 'back-end', 'full stack', 'fullstack', 'saas', 'react', 'next.js'] },
  { label: 'Fintech / Zakat', keywords: ['zakat', 'finance', 'fintech', 'payment', 'budget', 'money', 'donation', 'crowdfund', 'sadaqah', 'investment', 'banking'] },
  { label: 'Education', keywords: ['education', 'learning', 'teach', 'tutor', 'course', 'school', 'quran', "qur'an", 'hifz', 'study', 'student', 'islamic studies'] },
  { label: 'Community / Social Tools', keywords: ['community', 'social', 'network', 'connect', 'mosque', 'masjid', 'event', 'volunteer', 'matchmaking', 'directory'] },
  { label: 'Open Source / Dev Tools', keywords: ['open source', 'developer tool', 'devtool', 'library', 'framework', 'api', 'cli', 'plugin', 'sdk'] },
  { label: 'Health / Wellness', keywords: ['health', 'fitness', 'wellness', 'mental health', 'therapy', 'nutrition'] },
];

function keywordCluster(items) {
  const groups = KEYWORD_CLUSTERS.map(c => ({ label: c.label, members: [] }));
  const other  = { label: 'Other', members: [] };

  items.forEach(item => {
    const text = item.text.toLowerCase();
    let best = null;
    let bestScore = 0;

    KEYWORD_CLUSTERS.forEach((c, i) => {
      const score = c.keywords.reduce((n, kw) => n + (text.includes(kw) ? 1 : 0), 0);
      if (score > bestScore) { bestScore = score; best = i; }
    });

    if (best !== null) groups[best].members.push(item);
    else other.members.push(item);
  });

  return [...groups, other].filter(g => g.members.length > 0);
}

// ── AI-based clustering ──────────────────────────────────────────────────────
async function aiCluster(items) {
  const cfg      = getConfig();
  const provider = (cfg.aiProvider || 'smart-template').toLowerCase();
  const apiKey   = cfg.aiApiKey || null;

  const listText = items.map(it => `${it.id}: ${it.text.slice(0, 300)}`).join('\n');
  const prompt = `You are grouping hackathon/event sign-ups by what they actually want to work on or are interested in — even when they phrase it very differently (e.g. "an ML project" and "I want to train a model" and "AI/ML" all mean the same thing).

Submissions (id: their stated interest):
${listText}

Group these into 3-8 clusters based on shared meaning, not shared wording. Give each cluster a short, clear label (2-4 words). Every id must appear in exactly one group; use a group labeled "Other" for anything that doesn't fit elsewhere.

Respond with ONLY strict JSON, no other text, in this exact shape:
{"groups":[{"label":"AI / Machine Learning","ids":["id1","id2"]}]}`;

  let text;
  if (provider === 'ollama') {
    text = await callOpenAI(cfg.aiBaseUrl || 'http://localhost:11434/v1', cfg.aiModel || 'llama3.2', null, prompt);
  } else if (provider === 'groq') {
    if (!apiKey) throw new Error('AI_API_KEY required for Groq');
    text = await callOpenAI('https://api.groq.com/openai/v1', cfg.aiModel || 'llama-3.1-8b-instant', apiKey, prompt);
  } else if (provider === 'openai') {
    if (!apiKey) throw new Error('AI_API_KEY required for OpenAI');
    text = await callOpenAI(cfg.aiBaseUrl || 'https://api.openai.com/v1', cfg.aiModel || 'gpt-4o-mini', apiKey, prompt);
  } else if (provider === 'anthropic') {
    if (!apiKey) throw new Error('AI_API_KEY required for Anthropic');
    text = await callClaude(cfg.aiModel || 'claude-haiku-4-5-20251001', apiKey, prompt);
  } else {
    throw new Error('No AI provider configured');
  }

  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI response was not JSON');
  const parsed = JSON.parse(match[0]);
  if (!Array.isArray(parsed.groups)) throw new Error('AI response missing groups array');

  const byId = new Map(items.map(it => [it.id, it]));
  return parsed.groups
    .map(g => ({
      label: String(g.label || 'Other'),
      members: (g.ids || []).map(id => byId.get(id)).filter(Boolean),
    }))
    .filter(g => g.members.length > 0);
}

async function callOpenAI(baseUrl, model, apiKey, prompt) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, max_tokens: 1500, temperature: 0.2, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!res.ok) throw new Error(`AI provider ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callClaude(model, apiKey, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const data = await res.json();
  return data.content?.[0]?.text || '';
}

// ── Main export ────────────────────────────────────────────────────────────────
async function groupSubmissions(submissions) {
  const items = submissions
    .map(s => ({ id: s.id, name: s.name || 'Unknown', email: s.email || '', text: extractInterestText(s) }))
    .filter(it => it.text.length > 1);

  if (!items.length) return { groups: [], method: 'none' };

  const cfg      = getConfig();
  const provider = (cfg.aiProvider || 'smart-template').toLowerCase();

  if (provider !== 'smart-template' && provider !== 'none') {
    try {
      const groups = await aiCluster(items);
      if (groups.length) return { groups, method: 'ai' };
    } catch (err) {
      console.warn('[grouping] AI clustering failed, falling back to keywords:', err.message);
    }
  }

  return { groups: keywordCluster(items), method: 'keywords' };
}

module.exports = { groupSubmissions, extractInterestText };
