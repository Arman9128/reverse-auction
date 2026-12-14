import { useSyncExternalStore } from 'react';
import { asset } from '../assets';
import ru from './locales/ru.json';

/**
 * Translations. Language files live in ./locales/*.json (Russian is the source; English and Armenian mirror its keys —
 * `npm run i18n:check` verifies that). A value is either a string with {placeholders} or a plural object
 * { one, few, many, other } chosen by Intl.PluralRules for params.count.
 *
 * Only Russian (the source and fallback) is inside auction.js. English and Armenian are separate files next to it
 * (i18n/en.json, i18n/hy.json), fetched when needed: a visitor downloads one language, not three.
 */
export type Lang = 'ru' | 'en' | 'hy';

export const LANGS: { code: Lang; label: string; short: string; locale: string }[] = [
  { code: 'ru', label: 'Русский', short: 'RU', locale: 'ru-RU' },
  { code: 'en', label: 'English', short: 'EN', locale: 'en-US' },
  { code: 'hy', label: 'Հայերեն', short: 'HY', locale: 'hy-AM' },
];

type Plural = { one: string; other: string; few?: string; many?: string };
type Tree = { [k: string]: string | Plural | Tree };
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : T[K] extends { other: string } ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

/** Every translation key, derived from the Russian file. */
export type Key = Paths<typeof ru>;
export type Params = Record<string, string | number>;

const DICTS: Partial<Record<Lang, Tree>> = { ru: ru as Tree };
const pending: Partial<Record<Lang, Promise<boolean>>> = {};

/** Loads a language file once. Resolves false if it cannot be loaded (the widget then stays in Russian). */
export function loadLang(l: Lang): Promise<boolean> {
  if (DICTS[l]) return Promise.resolve(true);
  const v = window.ReverseAuctionConfig?.version;
  return (pending[l] ??= fetch(asset(`i18n/${l}.json`) + (v ? `?v=${encodeURIComponent(v)}` : ''))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((tree: Tree) => {
      DICTS[l] = tree;
      return true;
    })
    .catch((e) => {
      console.warn(`[auction] language file i18n/${l}.json not loaded:`, e);
      delete pending[l];
      return false;
    }));
}
const KEY = 'reverse-auction-demo:lang';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ru' || saved === 'en' || saved === 'hy') return saved;
  } catch {
    /* ignore */
  }
  // Russian by default. The host page may set another starting language explicitly
  // (ReverseAuctionConfig.lang); the browser language is not used.
  const fromHost = window.ReverseAuctionConfig?.lang;
  if (fromHost === 'en' || fromHost === 'hy') return fromHost;
  return 'ru';
}

const wanted: Lang = initial();
/** The shown language: the wanted one once its file is loaded (see ready()). */
let lang: Lang = 'ru';
const listeners = new Set<() => void>();

/** Before the first render: load the starting language (Russian needs nothing). */
export async function ready(): Promise<void> {
  if (wanted !== 'ru' && (await loadLang(wanted))) lang = wanted;
}

export const getLang = () => lang;
export const localeOf = (l: Lang = lang) => LANGS.find((x) => x.code === l)!.locale;

export async function setLang(l: Lang) {
  if (l === lang) return;
  if (!(await loadLang(l))) return;
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f());
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY && e.newValue && e.newValue !== lang && (e.newValue === 'ru' || e.newValue === 'en' || e.newValue === 'hy')) {
    const l = e.newValue;
    void loadLang(l).then((ok) => {
      if (!ok) return;
      lang = l;
      listeners.forEach((f) => f());
    });
  }
});

export const useLang = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => lang,
  );

function lookup(tree: Tree, key: string): string | Plural | undefined {
  let cur: string | Plural | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (!cur || typeof cur === 'string') return undefined;
    cur = (cur as Tree)[part];
  }
  return cur as string | Plural | undefined;
}

const pluralRules = new Map<string, Intl.PluralRules>();
function pluralForm(value: Plural, count: number): string {
  const loc = localeOf();
  let rules = pluralRules.get(loc);
  if (!rules) pluralRules.set(loc, (rules = new Intl.PluralRules(loc)));
  const cat = rules.select(count) as keyof Plural;
  return value[cat] ?? value.other;
}

const numFmt = new Map<string, Intl.NumberFormat>();
const fmtCount = (n: number) => {
  const loc = localeOf();
  let f = numFmt.get(loc);
  if (!f) numFmt.set(loc, (f = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 })));
  return f.format(n);
};

/** Look up a key in a dictionary that is only known at run time (e.g. product names by id); undefined if missing. */
export function tMaybe(key: string, params?: Params): string | undefined {
  const value = lookup(DICTS[lang] ?? (ru as Tree), key) ?? lookup(ru as Tree, key);
  if (value === undefined || typeof value === 'object' && !('other' in value)) return undefined;
  const str = typeof value === 'string' ? value : pluralForm(value, Number(params?.count ?? 0));
  if (!params) return str;
  return str.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = params[name];
    if (v === undefined) return m;
    return typeof v === 'number' ? fmtCount(v) : v;
  });
}

/** Translate a key into the current language. Numbers in params are formatted for the locale. */
export function t(key: Key, params?: Params): string {
  return tMaybe(key, params) ?? key;
}
