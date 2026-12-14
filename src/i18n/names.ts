import { getLang, t, tMaybe, type Lang } from './index';
import type { Account, DB, MsgParams, Product } from '../types';
import { account, money } from '../utils';

/**
 * Names that live in the data (products, categories, cities, companies, people) are stored in Russian.
 * These helpers show them in the current language: known names come from the language files,
 * generated names (bot shops and people) are translated word by word or transliterated.
 */

export const productName = (p: Product) => tMaybe(`products.${p.id}`) ?? p.name;
export const categoryName = (c: string) => tMaybe(`categories.${c}`) ?? c;
export const cityName = (c: string) => tMaybe(`cities.${c}`) ?? translit(c);
export const unitName = (u: string) => (u === 'шт.' ? t('common.pcs') : u);

export function accountName(a: Account) {
  return companyName(a.company);
}
export function personName(a: Account) {
  if (a.person === 'бот') return t('common.bot');
  if (a.person === 'покупатель') return t('common.buyer');
  return translit(a.person);
}

// ---------- companies ----------

const PREFIX: Record<string, Record<Lang, string>> = {
  Магазин: { ru: 'Магазин', en: 'Store', hy: 'Խանութ' },
  ООО: { ru: 'ООО', en: 'LLC', hy: 'ՍՊԸ' },
  ИП: { ru: 'ИП', en: 'Sole trader', hy: 'ԱՁ' },
};

/** English names of the parts bot shop names are built from (see seed.ts). */
const BRAND_EN: Record<string, string> = {
  Техно: 'Techno', Гаджет: 'Gadget', Мега: 'Mega', Цифра: 'Digit', Электро: 'Electro', Дом: 'Home', Спорт: 'Sport', Стиль: 'Style',
  Смарт: 'Smart', Вольт: 'Volt', Пиксель: 'Pixel', Комфорт: 'Comfort', Бум: 'Boom', Сфера: 'Sphere', Орбита: 'Orbit', Квант: 'Quantum',
  Сигнал: 'Signal', Атлас: 'Atlas', Мир: 'World', Лайт: 'Light', Нова: 'Nova', Ритм: 'Rhythm', Экспресс: 'Express', Полка: 'Shelf',
  Витрина: 'Showcase', Маркет: 'Market', Шоп: 'Shop', Плюс: 'Plus', Центр: 'Center', Склад: 'Depot', Мол: 'Mall', Мания: 'Mania',
  Лэнд: 'Land', Техника: 'Tech', и: '&',
};

function brand(name: string, lang: Lang) {
  if (lang === 'en') {
    // Split CamelCase brand words ("ЦифраПлюс" → "Цифра" + "Плюс") and translate the known parts.
    return name.replace(/[А-ЯЁ][а-яё]*|[а-яё]+/g, (w) => BRAND_EN[w] ?? translit(w, 'en'));
  }
  return translit(name, lang);
}

export function companyName(company: string, lang: Lang = getLang()) {
  if (lang === 'ru') return company;
  const quoted = company.match(/^(\S+) «(.+)»$/);
  if (quoted) {
    const prefix = PREFIX[quoted[1]]?.[lang] ?? translit(quoted[1], lang);
    const name = brand(quoted[2], lang);
    return lang === 'en' ? `${prefix} “${name}”` : `${prefix} «${name}»`;
  }
  const ip = company.match(/^ИП (.+)$/);
  if (ip) return `${PREFIX['ИП'][lang]} ${translit(ip[1], lang)}`;
  const numbered = company.match(/^Магазин №(\d+)$/);
  if (numbered) return `${PREFIX['Магазин'][lang]} ${lang === 'en' ? '#' : '№'}${numbered[1]}`;
  return translit(company, lang);
}

// ---------- transliteration ----------

const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
  я: 'ya',
};
const ARMENIAN: Record<string, string> = {
  а: 'ա', б: 'բ', в: 'վ', г: 'գ', д: 'դ', е: 'ե', ё: 'յո', ж: 'ժ', з: 'զ', и: 'ի', й: 'յ', к: 'կ', л: 'լ', м: 'մ', н: 'ն', о: 'ո',
  п: 'պ', р: 'ր', с: 'ս', т: 'տ', у: 'ու', ф: 'ֆ', х: 'խ', ц: 'ց', ч: 'չ', ш: 'շ', щ: 'շչ', ъ: '', ы: 'ը', ь: '', э: 'է', ю: 'յու',
  я: 'յա',
};

/** Russian → Latin or Armenian letters, word by word. Text in other scripts passes through unchanged. */
export function translit(text: string, lang: Lang = getLang()): string {
  if (lang === 'ru' || !/[А-Яа-яЁё]/.test(text)) return text;
  const table = lang === 'en' ? LATIN : ARMENIAN;
  return text.replace(/[А-Яа-яЁё]+/g, (word) => {
    let w = word.toLowerCase();
    // Endings that read better shortened: Дмитрий → Dmitry / Դմիտրի.
    if (w.endsWith('ий')) w = w.slice(0, -2) + (lang === 'en' ? 'y' : 'и');
    let out = '';
    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      // Armenian writes a word-initial "o" as «օ» and "е" as «ե» only inside words («է» at the start).
      if (lang === 'hy' && i === 0 && ch === 'о') out += 'օ';
      else if (lang === 'hy' && i === 0 && ch === 'е') out += 'ե';
      else out += table[ch] ?? ch;
    }
    const upper = word[0] !== word[0].toLowerCase();
    if (!upper) return out;
    if (word.length > 1 && word === word.toUpperCase()) return out.toUpperCase();
    return out.charAt(0).toUpperCase() + out.slice(1);
  });
}

// ---------- stored messages ----------

const MONEY = new Set(['price', 'min', 'start']);
/** Quantities: printed with the unit ("2 шт.", "1 pc", "3 հատ"). */
const PIECES = new Set(['qty', 'passed', 'back']);

/** Renders a stored feed item or notice in the current language. */
export function message(db: DB, key: string, params: MsgParams): string {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === 'product') {
      const p = db.products.find((x) => x.id === v);
      out[k] = p ? productName(p) : String(v);
    } else if (k === 'who') {
      const a = db.accounts.find((x) => x.id === v);
      out[k] = a ? accountName(a) : String(v);
    } else if (k === 'city') out[k] = cityName(String(v));
    else if (MONEY.has(k) && typeof v === 'number') out[k] = money(v);
    else if (PIECES.has(k) && typeof v === 'number') out[k] = t('common.nPcs', { count: v });
    else out[k] = v;
  }
  return tMaybe(key, out) ?? key;
}

/** Name of the account by id, for components. */
export const nameOf = (db: DB, id: string) => accountName(account(db, id));
