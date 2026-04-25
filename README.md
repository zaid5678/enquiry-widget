# EnquiryWidget

A self-hosted, embeddable event booking and enquiry form for any website. Drop one script tag into any page and get a beautifully designed form that generates personalised confirmation emails, notifies you through a built-in dashboard, and logs every submission — with no database, no API key, and no configuration required to get started.

---

## The completely free stack

Every part of this platform has a free option. Not "free trial" — genuinely free, no credit card.

| Part | Free option | What you need |
|---|---|---|
| Server hosting | [Render](https://render.com) free tier | GitHub account |
| AI replies | Smart Templates (built-in) | Nothing |
| Better AI | [Groq](https://console.groq.com) free tier | Free account |
| Email notifications | [Resend](https://resend.com) free tier (3,000/month) | Free account |
| Dashboard | Built-in at `/dashboard` | Nothing |

---

## Deploy to Render (free, always-on hosting)

This gets your server running in the cloud so it works 24/7 without your laptop.

1. **Fork or push** this repo to your GitHub account
2. Go to [render.com](https://render.com) → **New Web Service**
3. Connect your GitHub repo
4. Set these values:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `node index.js`
   - **Plan:** Free
5. Click **Deploy** — Render will give you a URL like `https://enquiry-widget-xxxx.onrender.com`
6. Open that URL — the setup wizard will guide you through the rest

**Setting environment variables on Render:** Go to your service → **Environment** → add key/value pairs. The setup wizard's final step gives you a ready-to-paste list of all your settings as environment variables.

---

## Quick Start — run locally

```bash
# 1. Clone and install
git clone https://github.com/zaid5678/enquiry-widget.git
cd enquiry-widget
bash setup.sh

# 2. Start the server
cd server && npm start
```

Then open **http://localhost:3001** — the setup wizard runs in the browser. No config files to edit.

The form works immediately with zero configuration. The wizard lets you optionally add email notifications and upgrade to a better AI model.

---

## How to Embed

### Option A — Auto-init via data attributes (simplest)

```html
<div id="enquiry-form"></div>

<script
  src="https://your-domain.com/widget/enquiry-widget.min.js"
  data-target="#enquiry-form"
  data-api="https://your-domain.com/api/enquiry"
  data-title="Book Your Event"
  data-accent="#C4652E"
  data-event-types="Wedding,Corporate Event,Birthday Party,Private Dining,Other"
  data-budget-ranges="Under £500,£500–£1000,£1000–£2500,£2500–£5000,£5000+"
></script>
```

### Option B — JavaScript init (more control)

```html
<div id="enquiry-form"></div>
<script src="https://your-domain.com/widget/enquiry-widget.min.js"></script>
<script>
  EnquiryWidget.init({
    target: '#enquiry-form',
    apiEndpoint: 'https://your-domain.com/api/enquiry',
    accentColor: '#C4652E',
    title: 'Book Your Event',
    subtitle: 'Tell us about your event and we'll be in touch within 24 hours.',
    eventTypes: ['Wedding', 'Corporate Event', 'Birthday Party', 'Private Dining', 'Other'],
    budgetRanges: ['Under £500', '£500–£1,000', '£1,000–£2,500', '£2,500–£5,000', '£5,000+'],
    referralSources: ['Google', 'Instagram', 'Facebook', 'Friend or Family', 'Other'],
    successMessage: 'Thank you — we'll be in touch!',
    successSubMessage: 'Check your inbox for a confirmation.',
    showBranding: false
  });
</script>
```

### Option C — Use your own existing HTML form

If you already have a form on your website and just want to connect it to this backend (for AI replies, email notifications, and logging), use the **Form Bridge**:

```html
<!-- Your existing form — add data-enquiry-bridge to connect it -->
<form id="my-form" data-enquiry-bridge
  data-api="https://your-domain.com/api/enquiry"
  data-success-message="Thank you! We'll be in touch shortly."
>
  <!-- Field names must match: name, email, phone, eventType, preferredDate,
       guestCount, budgetRange, message, referralSource -->
  <input name="name"    type="text"  placeholder="Your name"   required>
  <input name="email"   type="email" placeholder="Your email"  required>
  <input name="phone"   type="tel"   placeholder="Phone (optional)">
  <textarea name="message" required placeholder="Tell us about your event"></textarea>
  <button type="submit">Send Enquiry</button>
</form>

<script src="https://your-domain.com/widget/enquiry-form-bridge.min.js"></script>
```

The bridge script handles submission, loading states, validation errors from the server, and shows a success or error message — without touching your form's visual design at all.

---

## Configuration Options

All options can be set via the JS init object or via `data-*` attributes on the script tag.

| Option | Data Attribute | Default | Description |
|---|---|---|---|
| `target` | `data-target` | `#enquiry-form` | CSS selector for the container element |
| `apiEndpoint` | `data-api` | `http://localhost:3001/api/enquiry` | Your server's API endpoint |
| `accentColor` | `data-accent` | `#C4652E` | Accent colour for focus states and the submit button |
| `title` | `data-title` | `Book Your Event` | Heading shown at the top of the form |
| `subtitle` | `data-subtitle` | *(default text)* | Subheading shown below the title |
| `eventTypes` | `data-event-types` | *(list)* | Comma-separated list of event type options |
| `budgetRanges` | `data-budget-ranges` | *(list)* | Comma-separated list of budget range options |
| `referralSources` | `data-referral-sources` | *(list)* | Comma-separated list of referral source options |
| `successMessage` | `data-success-message` | `Thank you!…` | Heading shown after successful submission |
| `successSubMessage` | — | *(default text)* | Body text shown after successful submission |
| `showBranding` | `data-show-branding` | `false` | Show "Powered by EnquiryWidget" footer |

---

## AI Setup — Free Options

The AI features (personalised email replies + owner briefing) work with several providers. **No credit card is required** for the recommended options.

### Option 1: Groq (recommended — free, cloud)

Groq gives you 14,400 free AI requests per day — far more than any normal business will use.

1. Sign up at [console.groq.com](https://console.groq.com) — no credit card required
2. Create an API key under **API Keys**
3. Set in your `.env`:
   ```
   AI_PROVIDER=groq
   AI_API_KEY=your-groq-api-key
   ```

### Option 2: Ollama (100% offline and free)

Run AI locally on your own machine — no internet, no API key, completely private.

1. Install Ollama from [ollama.com](https://ollama.com)
2. Pull a model: `ollama pull llama3.2` (downloads ~2 GB)
3. Set in your `.env`:
   ```
   AI_PROVIDER=ollama
   # No API key needed
   ```
   Ollama must be running (`ollama serve`) when the server is active.

### Option 3: Disable AI (fallback templates only)

If you don't want AI at all, set `AI_PROVIDER=none`. Emails will still be sent using a sensible built-in fallback template — the form will work perfectly without any AI.

```
AI_PROVIDER=none
```

### Other providers (paid)

| Provider | `AI_PROVIDER` value | Notes |
|---|---|---|
| OpenAI | `openai` | Set `AI_API_KEY` to your OpenAI key. Default model: `gpt-4o-mini` |
| Anthropic | `anthropic` | Set `AI_API_KEY` to your Anthropic key. Default model: `claude-haiku-4-5-20251001` |
| Any OpenAI-compatible API | `openai` | Set `AI_BASE_URL` to override the endpoint |

---

## Environment Variables

Edit `server/.env` (copied from `server/.env.example` during setup):

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Port for the Express server (default: `3001`) |
| `CORS_ORIGINS` | Yes | Comma-separated list of allowed website origins |
| `AI_PROVIDER` | No | AI provider: `groq` (default), `ollama`, `openai`, `anthropic`, `none` |
| `AI_API_KEY` | See above | API key for cloud AI providers (not needed for Ollama or `none`) |
| `AI_MODEL` | No | Override the AI model (sensible defaults set per provider) |
| `AI_BASE_URL` | No | Override the AI API base URL (useful for Ollama on a custom port) |
| `SMTP_HOST` | Yes | SMTP server hostname |
| `SMTP_PORT` | Yes | SMTP port (`587` for TLS, `465` for SSL) |
| `SMTP_SECURE` | Yes | `true` for port 465 (SSL), `false` for 587 (TLS) |
| `SMTP_USER` | Yes | SMTP username (usually your email address) |
| `SMTP_PASS` | Yes | SMTP password or app-specific password |
| `BUSINESS_NAME` | Yes | Your business name (shown in emails) |
| `BUSINESS_EMAIL` | Yes | Where owner notification emails are sent |
| `BUSINESS_PHONE` | No | Shown in the confirmation email footer |
| `BUSINESS_WEBSITE` | No | Shown in the confirmation email footer |

---

## SMTP Setup Guides

### Gmail

1. Enable 2-step verification on your Google account
2. Go to **Google Account → Security → App passwords**
3. Create an app password for "Mail"
4. Use these settings:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your@gmail.com
   SMTP_PASS=your-16-char-app-password
   ```

### SendGrid

1. Create a free account at sendgrid.com and verify your sender domain
2. Go to **Settings → API Keys → Create API Key** (Mail Send permissions)
3. Use these settings:
   ```
   SMTP_HOST=smtp.sendgrid.net
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=apikey
   SMTP_PASS=your-sendgrid-api-key
   ```

### Mailgun

1. Create an account at mailgun.com and add/verify your domain
2. Go to **Sending → Domain settings → SMTP credentials**
3. Use these settings:
   ```
   SMTP_HOST=smtp.mailgun.org
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=postmaster@your-domain.com
   SMTP_PASS=your-mailgun-smtp-password
   ```

---

## Deploying

### Railway (recommended — free tier available)

1. Push your code to a GitHub repository
2. Go to [railway.app](https://railway.app), create a new project from your repo
3. Set the root directory to `server`
4. Add all your environment variables in the Railway dashboard
5. Railway will detect it's a Node app and deploy automatically
6. Copy the generated URL and update `CORS_ORIGINS` and your embed code

### Render

1. Create a new **Web Service** at [render.com](https://render.com)
2. Connect your GitHub repo
3. Set **Root Directory** to `server`, **Build Command** to `npm install`, **Start Command** to `npm start`
4. Add environment variables in the Render dashboard
5. Use the generated `onrender.com` URL in your widget embed code

### VPS (Ubuntu/Debian)

```bash
# On your server
git clone https://github.com/your-org/enquiry-widget.git
cd enquiry-widget
bash setup.sh
# Edit server/.env with your details

# Install PM2 to keep the server running
npm install -g pm2
cd server
pm2 start index.js --name enquiry-widget
pm2 save
pm2 startup   # follow the printed command to enable on boot
```

Use nginx as a reverse proxy — point `location /api` to `http://localhost:3001`.

---

## Customising Colours and Fonts

The widget loads **DM Sans** and **Fraunces** from Google Fonts automatically. To change the accent colour, pass `accentColor` in the config (or `data-accent` attribute) — it affects focus rings, the submit button, and the textarea accent bar.

The fonts, background colours, and spacing are hardcoded in `widget/src/styles.js`. Edit that file and re-run `node widget/build.js` to produce a new build.

---

## Submission Logs

Every submission is appended to `server/submissions.json` as a simple JSON audit trail. No database needed. The file is created automatically on first submission.

---

## Troubleshooting

**"CORS: origin is not permitted"**
Add your website's full origin (e.g. `https://yourbusiness.com`) to `CORS_ORIGINS` in your `.env` file.

**Emails not sending**
- Check your SMTP credentials are correct
- For Gmail, make sure you're using an **App Password**, not your regular password
- Check the server console for error messages

**"AI generation failed" in the logs**
- Check that `AI_PROVIDER` is set correctly and `AI_API_KEY` is valid (if using a cloud provider)
- For Ollama, make sure Ollama is running (`ollama serve`) and the model is downloaded
- Emails will still be sent using fallback templates regardless — the form never breaks due to AI failures

**Widget not appearing**
- Check the browser console for JavaScript errors
- Make sure the `target` selector matches an element that exists in the DOM
- If loading from a file path, serve via a local server (e.g. `npx serve .`) — some browsers block `file://` origins

**Rate limit hit during testing**
The limit is 5 submissions per IP per 15 minutes. Restart the server to reset during development.
