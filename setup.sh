#!/usr/bin/env bash
set -e

# ── Colour helpers ─────────────────────────────────────────────────────────────
BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m' # No Colour

ok()   { echo -e "${GREEN}  ✓${NC}  $1"; }
warn() { echo -e "${YELLOW}  ⚠${NC}  $1"; }
fail() { echo -e "${RED}  ✗${NC}  $1"; exit 1; }
step() { echo -e "\n${BOLD}$1${NC}"; }

echo ""
echo -e "${BOLD}  EnquiryWidget — Setup${NC}"
echo "  ──────────────────────────────────"

# ── 1. Check Node.js ───────────────────────────────────────────────────────────
step "1. Checking Node.js..."
if ! command -v node >/dev/null 2>&1; then
  fail "Node.js is not installed. Download it from https://nodejs.org (v18 or later)."
fi

NODE_VER=$(node -e "process.stdout.write(process.versions.node)")
NODE_MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 18 ]; then
  fail "Node.js v18 or later is required. You have v$NODE_VER. Update at https://nodejs.org."
fi
ok "Node.js v$NODE_VER detected"

# ── 2. Install server dependencies ────────────────────────────────────────────
step "2. Installing server dependencies..."
cd "$(dirname "$0")/server"
npm install --prefer-offline --no-audit --no-fund 2>&1 | tail -3
ok "Dependencies installed"
cd ..

# ── 3. Create .env if it doesn't exist ────────────────────────────────────────
step "3. Creating .env file..."
if [ -f "server/.env" ]; then
  warn "server/.env already exists — skipping (your settings are safe)"
else
  cp server/.env.example server/.env
  ok "server/.env created from .env.example"
fi

# ── 4. Build the widget ────────────────────────────────────────────────────────
step "4. Building widget..."
node widget/build.js
ok "Widget built → widget/dist/enquiry-widget.min.js"

# ── Done ───────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}  Setup complete!${NC}"
echo "  ──────────────────────────────────"
echo ""
echo "  Next steps:"
echo ""
echo "  1. Edit ${BOLD}server/.env${NC} and fill in:"
echo "     • ANTHROPIC_API_KEY  — get one at https://console.anthropic.com"
echo "     • SMTP_* variables   — see README for Gmail/SendGrid/Mailgun guides"
echo "     • BUSINESS_* details — your business name, email, phone, website"
echo ""
echo "  2. Start the server:"
echo "     ${BOLD}cd server && npm start${NC}"
echo ""
echo "  3. Open the demo page:"
echo "     ${BOLD}http://localhost:3001/demo${NC}"
echo ""
echo "  4. Embed the widget on your website — see README for the one-liner."
echo ""
