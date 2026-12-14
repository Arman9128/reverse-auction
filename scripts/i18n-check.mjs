// Checks that every language file has exactly the keys of the Russian one, with the same {placeholders}.
// Run: npm run i18n:check (also part of npm run build).
import { readFileSync } from 'node:fs';

const dir = new URL('../src/i18n/locales/', import.meta.url);
const load = (lang) => JSON.parse(readFileSync(new URL(`${lang}.json`, dir), 'utf8'));
const isPlural = (v) => v && typeof v === 'object' && 'other' in v;

function flatten(tree, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string' || isPlural(v)) out[key] = v;
    else flatten(v, key, out);
  }
  return out;
}
const placeholders = (v) => {
  const text = typeof v === 'string' ? v : Object.values(v).join(' ');
  return [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(',');
};

const base = flatten(load('ru'));
let errors = 0;
for (const lang of ['en', 'hy']) {
  const other = flatten(load(lang));
  for (const key of Object.keys(base)) {
    if (!(key in other)) {
      console.error(`${lang}: missing ${key}`);
      errors++;
    } else if (placeholders(base[key]) !== placeholders(other[key])) {
      console.error(`${lang}: ${key} has {${placeholders(other[key])}} instead of {${placeholders(base[key])}}`);
      errors++;
    }
  }
  for (const key of Object.keys(other)) {
    if (!(key in base)) {
      console.error(`${lang}: extra key ${key}`);
      errors++;
    }
  }
}
if (errors) {
  console.error(`i18n: ${errors} problem(s)`);
  process.exit(1);
}
console.log(`i18n: ${Object.keys(base).length} keys, ru / en / hy in sync`);
