#!/usr/bin/env node
/**
 * Scope reference/hexbee/hexbee-store.html styles for Gumasta shop theme.
 * Output: apps/web/src/styles/hexbee-reference.css
 */
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const htmlPath = path.join(root, 'reference/hexbee/hexbee-store.html');
const outPath = path.join(root, 'apps/web/src/styles/hexbee-reference.css');

const html = fs.readFileSync(htmlPath, 'utf8');
const m = html.match(/<style>([\s\S]*?)<\/style>/);
if (!m) {
  console.error('No <style> in reference HTML');
  process.exit(1);
}

let css = m[1];

// Drop prototype :root (tokens live in globals.css + --hb-* here)
css = css.replace(/:root\s*\{[\s\S]*?\}/, '');

const SCOPE = 'html[data-store-theme=\'hexbee\']';

function scopeSelectors(block) {
  return block.replace(/(^|})\s*([^@{}][^{]*)\{/g, (full, before, sel) => {
    const trimmed = sel.trim();
    if (!trimmed || trimmed.startsWith('@')) return full;
    const parts = trimmed.split(',').map((p) => {
      const s = p.trim();
      if (s === 'body') return `${SCOPE} body`;
      if (s === 'html') return SCOPE;
      if (s.startsWith(SCOPE)) return s;
      return `${SCOPE} ${s}`;
    });
    return `${before} ${parts.join(', ')} {`;
  });
}

// Zero-specificity scope so HexBee's own cascade order is unchanged.
const WHERE_SCOPE = `:where(${SCOPE})`;

function scopeOne(sel) {
  const s = sel.trim();
  if (!s || s.startsWith(SCOPE) || s.startsWith(WHERE_SCOPE)) return s;
  if (s === 'html') return SCOPE;
  if (s.startsWith('html')) return `${SCOPE}${s.slice(4)}`;
  return `${WHERE_SCOPE} ${s}`;
}

/** Brace-aware: scopes every style rule (incl. inside @media/@supports), skips @keyframes/@font-face. */
export function scopeAllRules(input) {
  let out = '';
  let i = 0;
  const len = input.length;
  const stack = [];
  let buf = '';
  while (i < len) {
    if (input.startsWith('/*', i)) {
      const end = input.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      if (buf.trim()) {
        buf += input.slice(i, stop);
      } else {
        out += buf + input.slice(i, stop);
        buf = '';
      }
      i = stop;
      continue;
    }
    const ch = input[i];
    if (ch === '{') {
      const head = buf.trim();
      const lead = buf.slice(0, buf.length - buf.trimStart().length);
      const inOpaque = stack.includes('opaque');
      if (head.startsWith('@')) {
        const opaque = /^@(-webkit-)?keyframes|^@font-face|^@page/.test(head);
        stack.push(opaque ? 'opaque' : 'group');
        out += lead + head + '{';
      } else {
        stack.push('rule');
        out += lead + (inOpaque ? head : head.split(',').map(scopeOne).join(', ')) + '{';
      }
      buf = '';
      i += 1;
      continue;
    }
    if (ch === '}') {
      out += buf + '}';
      buf = '';
      stack.pop();
      i += 1;
      continue;
    }
    if (ch === ';' && stack[stack.length - 1] !== 'rule' && buf.trim().startsWith('@')) {
      out += buf + ';';
      buf = '';
      i += 1;
      continue;
    }
    buf += ch;
    i += 1;
  }
  return out + buf;
}

if (process.env.HEXBEE_RESCOPE_ONLY === '1') {
  const existing = fs.readFileSync(outPath, 'utf8');
  fs.writeFileSync(outPath, scopeAllRules(existing));
  console.log('Re-scoped', outPath);
  process.exit(0);
}

const scoped = scopeAllRules(scopeSelectors(css));

const hbVars = `
/* HexBee reference tokens (--hb-*) */
${SCOPE},
${SCOPE} body {
  --hb-gold: #f4a916;
  --hb-amber: #d97a06;
  --hb-honey: #ffc83d;
  --hb-brown: #3a2210;
  --hb-brown-2: #6b3f1d;
  --hb-cream: #fff6e3;
  --hb-cream-2: #fdebc4;
  --hb-leaf: #4e7a2a;
  --hb-ghee: #f7d774;
  --hb-white: #fffdf8;
  --hb-muted: #8a6a4b;
  --hb-line: rgba(58, 34, 16, 0.1);
  --hb-ok: #2f8f46;
  --hb-err: #c8371d;
  --radius: 22px;
  --shadow: 0 18px 40px -18px rgba(58, 34, 16, 0.45);
  --font-display: var(--font-display, 'Fraunces', serif);
  --font-body: var(--font-sans, 'Manrope', system-ui, sans-serif);
  --tabbar-h: 64px;
  --color-sun: var(--hb-gold);
  --color-forest: var(--hb-leaf);
  --color-ink: var(--hb-brown);
  --color-surface: var(--hb-cream);
}
`;

const header = `/* AUTO-GENERATED from reference/hexbee/hexbee-store.html — run: node scripts/build-hexbee-theme-css.mjs */\n`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, header + hbVars + scoped);
console.log('Wrote', outPath, scoped.length + hbVars.length, 'chars');
