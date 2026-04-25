#!/usr/bin/env node
/**
 * Widget build script — concatenates source files into a single distributable IIFE.
 * Run with: node build.js
 * Output: widget/dist/enquiry-widget.min.js
 */

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');

if (!fs.existsSync(DIST)) fs.mkdirSync(DIST, { recursive: true });

const config  = fs.readFileSync(path.join(SRC, 'config.js'),  'utf8');
const styles  = fs.readFileSync(path.join(SRC, 'styles.js'),  'utf8');
const widget  = fs.readFileSync(path.join(SRC, 'widget.js'),  'utf8');
const bridge  = fs.readFileSync(path.join(SRC, 'form-bridge.js'), 'utf8');

const banner = `/* EnquiryWidget v1.0.0 — https://github.com/your-org/enquiry-widget */\n`;

// ── Main widget bundle ────────────────────────────────────────────────────────
const widgetOutput = banner +
  `(function(window, document) {\n'use strict';\n\n` +
  `// ── config.js ────────────────────────────────────────────────────────────\n` +
  config + `\n\n` +
  `// ── styles.js ────────────────────────────────────────────────────────────\n` +
  styles + `\n\n` +
  `// ── widget.js ────────────────────────────────────────────────────────────\n` +
  widget + `\n\n` +
  `// Export to window for manual init\n` +
  `window.EnquiryWidget = EnquiryWidget;\n` +
  `\n})(window, document);\n`;

const widgetPath = path.join(DIST, 'enquiry-widget.min.js');
fs.writeFileSync(widgetPath, widgetOutput, 'utf8');
const widgetKb = (fs.statSync(widgetPath).size / 1024).toFixed(1);

// ── Form bridge bundle ────────────────────────────────────────────────────────
const bridgePath = path.join(DIST, 'enquiry-form-bridge.min.js');
fs.writeFileSync(bridgePath, banner + bridge, 'utf8');
const bridgeKb = (fs.statSync(bridgePath).size / 1024).toFixed(1);

console.log(`\n  Widget built successfully`);
console.log(`  • widget/dist/enquiry-widget.min.js       (${widgetKb} kB) — drop-in widget`);
console.log(`  • widget/dist/enquiry-form-bridge.min.js  (${bridgeKb} kB) — connects your own form`);
console.log(`  Ready to embed!\n`);
