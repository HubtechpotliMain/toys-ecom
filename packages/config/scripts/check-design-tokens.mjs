#!/usr/bin/env node
/** CI check: block raw Tailwind palette classes; warn on generic shadows/radius where brand tokens exist */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(import.meta.dirname, '../../../apps');
const FORBIDDEN = /text-(green|red|blue|yellow)-\d+|bg-(green|red|blue|yellow)-\d+/g;
const BRAND_WARN =
  /\bshadow-(sm|md|lg|xl)\b|\brounded-lg\b(?![\w-])|\bbg-primary\b(?![\w-])/g;
const SKIP = new Set(['node_modules', '.next', 'dist', '.turbo']);
const violations = [];
const warnings = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx|ts|jsx|js)$/.test(name)) {
      const content = readFileSync(p, 'utf8');
      const forbidden = content.match(FORBIDDEN);
      if (forbidden) violations.push({ file: p, matches: [...new Set(forbidden)] });
      const warn = content.match(BRAND_WARN);
      if (warn) warnings.push({ file: p, matches: [...new Set(warn)] });
    }
  }
}

walk(ROOT);
if (warnings.length) {
  console.warn('Brand token suggestions (prefer shadow-soft, rounded-friendly, bg-joy-*):');
  for (const w of warnings) console.warn(`  ${w.file}: ${w.matches.join(', ')}`);
}
if (violations.length) {
  console.error('EDS token violations (use semantic colors):');
  for (const v of violations) console.error(`  ${v.file}: ${v.matches.join(', ')}`);
  process.exit(1);
}
console.log('EDS color token check passed.');
