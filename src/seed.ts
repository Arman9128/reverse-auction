import { closeOrder, settleLot } from './payments';
import type { Account, DB, Lot, Participant, Product } from './types';
import { niceStep, pick, rand, randInt, roundTo } from './utils';

export const DB_VERSION = 8;

// Black Friday catalog. basePrice = the regular price before the sale.
const products: Product[] = [
  { id: 'p-phone', name: 'Смартфон 6,7″ 256 ГБ, 5G', category: 'Смартфоны', unit: 'шт.', basePrice: 89990 },
  { id: 'p-buds', name: 'Беспроводные наушники с шумоподавлением', category: 'Аудио', unit: 'шт.', basePrice: 24990 },
  { id: 'p-tv', name: 'Телевизор 55″ 4K QLED', category: 'Телевизоры', unit: 'шт.', basePrice: 64990 },
  { id: 'p-robot', name: 'Робот-пылесос с влажной уборкой', category: 'Техника для дома', unit: 'шт.', basePrice: 39990 },
  { id: 'p-coffee', name: 'Кофемашина автоматическая с капучинатором', category: 'Кухня', unit: 'шт.', basePrice: 54990 },
  { id: 'p-sneakers', name: 'Кроссовки беговые, амортизация', category: 'Обувь', unit: 'шт.', basePrice: 12990 },
  { id: 'p-watch', name: 'Умные часы с GPS и NFC', category: 'Гаджеты', unit: 'шт.', basePrice: 19990 },
  { id: 'p-console', name: 'Игровая консоль 1 ТБ + геймпад', category: 'Игры', unit: 'шт.', basePrice: 54990 },
  { id: 'p-laptop', name: 'Ноутбук 14″ OLED, 16 ГБ / 512 ГБ', category: 'Ноутбуки', unit: 'шт.', basePrice: 99990 },
  { id: 'p-jacket', name: 'Куртка зимняя мембранная', category: 'Одежда', unit: 'шт.', basePrice: 15990 },
  { id: 'p-toaster', name: 'Тостер на 2 ломтика, 850 Вт', category: 'Кухня', unit: 'шт.', basePrice: 5990 },
  { id: 'p-scooter', name: 'Электросамокат, запас хода 40 км', category: 'Транспорт', unit: 'шт.', basePrice: 44990 },
];

// ---------------------------------------------------------------------------
// Accounts. Demo accounts are fixed; bots are generated and keep joining over time (see sim.ts).
// ---------------------------------------------------------------------------

const humans: Account[] = [
  { id: 's-1', role: 'supplier', company: 'Магазин «ЦифраПлюс»', person: 'Алексей Морозов', city: 'Москва', bot: false, productIds: ['p-phone', 'p-buds', 'p-watch', 'p-laptop', 'p-console'] },
  { id: 's-2', role: 'supplier', company: 'ООО «ДомТехника»', person: 'Марина Лебедева', city: 'Санкт-Петербург', bot: false, productIds: ['p-tv', 'p-robot', 'p-coffee', 'p-toaster'] },
  { id: 's-3', role: 'supplier', company: 'Магазин «Спорт и Стиль»', person: 'Игорь Ковалёв', city: 'Казань', bot: false, productIds: ['p-sneakers', 'p-jacket', 'p-scooter', 'p-watch'] },
  { id: 'b-1', role: 'buyer', company: 'Ольга Смирнова', person: 'покупатель', city: 'Москва', bot: false, productIds: [], paid: 6, failed: 0 },
  { id: 'b-2', role: 'buyer', company: 'Дмитрий Орлов', person: 'покупатель', city: 'Нижний Новгород', bot: false, productIds: [], paid: 3, failed: 1, strikes: 1 },
  { id: 'b-3', role: 'buyer', company: 'Елена Фёдорова', person: 'покупатель', city: 'Краснодар', bot: false, productIds: [] },
];

export const MAX_BOT_SUPPLIERS = 80;
export const MAX_BOT_BUYERS = 1000;
const START_BOT_SUPPLIERS = 8;
const START_BOT_BUYERS = 25;
/** Black Friday rule: at most this many items of one product per buyer. */
export const MAX_PER_BUYER = 5;

const CITIES = [
  'Москва', 'Санкт-Петербург', 'Екатеринбург', 'Новосибирск', 'Казань', 'Самара', 'Ростов-на-Дону', 'Краснодар', 'Нижний Новгород',
  'Челябинск', 'Уфа', 'Пермь', 'Воронеж', 'Красноярск', 'Тюмень', 'Омск', 'Волгоград', 'Саратов', 'Ярославль', 'Иркутск',
  'Тула', 'Калининград', 'Владивосток', 'Хабаровск', 'Ставрополь', 'Липецк', 'Барнаул', 'Томск', 'Курск', 'Белгород',
];
const SHOP_ROOTS = [
  'Техно', 'Гаджет', 'Мега', 'Цифра', 'Электро', 'Дом', 'Спорт', 'Стиль', 'Смарт', 'Вольт', 'Пиксель', 'Комфорт', 'Бум', 'Сфера',
  'Орбита', 'Квант', 'Сигнал', 'Атлас', 'Мир', 'Лайт', 'Нова', 'Ритм', 'Экспресс', 'Полка', 'Витрина',
];
const SHOP_TAILS = ['Маркет', 'Шоп', 'Плюс', 'Point', 'Store', 'Центр', 'Склад', 'Мол', 'Мания', 'Лэнд'];
const FIRST = [
  'Анна', 'Мария', 'Елена', 'Ольга', 'Наталья', 'Ирина', 'Светлана', 'Татьяна', 'Юлия', 'Дарья', 'Екатерина', 'Алина', 'Ксения', 'Полина',
  'Алексей', 'Дмитрий', 'Сергей', 'Андрей', 'Иван', 'Максим', 'Павел', 'Артём', 'Никита', 'Егор', 'Роман', 'Кирилл', 'Михаил', 'Олег',
];
const INITIALS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЧШЯ';

function shopName(db: DB): string {
  const taken = new Set(db.accounts.map((a) => a.company));
  for (let i = 0; i < 50; i++) {
    const name = Math.random() < 0.2
      ? `ИП ${pick(['Соколов', 'Ершов', 'Белова', 'Гусев', 'Кравцова', 'Титов', 'Захаров', 'Лосева', 'Панин', 'Носова'])} ${pick([...INITIALS])}. ${pick([...INITIALS])}.`
      : `${pick(['Магазин', 'Магазин', 'ООО'])} «${pick(SHOP_ROOTS)}${pick(SHOP_TAILS)}»`;
    if (!taken.has(name)) return name;
  }
  return `Магазин №${db.seq}`;
}

/** Creates a bot account. Bot suppliers specialise in a few products — only they compete on such a lot. */
export function makeBot(db: DB, role: 'supplier' | 'buyer', joinedAt: number): Account {
  const shuffled = [...db.products].sort(() => Math.random() - 0.5);
  const acc: Account = {
    id: `${role === 'supplier' ? 'sb' : 'bb'}-${++db.seq}`,
    role,
    company: role === 'supplier' ? shopName(db) : `${pick(FIRST)} ${pick([...INITIALS])}.`,
    person: 'бот',
    city: pick(CITIES),
    bot: true,
    productIds: role === 'supplier' ? shuffled.slice(0, randInt(3, 6)).map((p) => p.id) : [],
    joinedAt,
  };
  if (role === 'buyer') {
    // Some purchase history, so ratings differ from the start.
    acc.paid = randInt(0, 25);
    acc.failed = Math.random() < 0.7 ? 0 : randInt(1, 5);
  }
  db.accounts.push(acc);
  return acc;
}

export const LOT_MIN_MS = 3 * 60_000;
export const LOT_MAX_MS = 5 * 60_000;

/** People buy 1–3 items; 1 is the most common. */
export const randomQty = (_unit?: string) => pick([1, 1, 1, 2, 2, 3]);
export const avgQty = (_unit?: string) => 1.7;
/** Items in one Black Friday lot. */
export const volumeFor = (_unit?: string) => randInt(3, 12) * 10;

/** Black Friday start price: already a little below the regular price. */
export function startPriceFor(p: Product) {
  return roundTo(p.basePrice * rand(0.86, 0.95), niceStep(p.basePrice)) - 10;
}
/** Suggested minimum: how low a seller is ready to go. */
export function suggestedMin(startPrice: number, step = niceStep(startPrice)) {
  return roundTo(startPrice * 0.82, step);
}
/** A bot's private minimum for one lot. */
export const botMinFor = (lot: Lot) => roundTo(lot.startPrice * rand(0.7, 0.9), lot.step);

export function sellersOf(db: DB, productId: string) {
  return db.accounts.filter((a) => a.role === 'supplier' && a.bot && a.productIds.includes(productId));
}

export function participant(lot: Lot, supplierId: string): Participant | undefined {
  return lot.participants.find((p) => p.supplierId === supplierId);
}

/** Builds a lot; with `until` > startAt it also gets a believable bid / order history. */
export function makeLot(
  db: DB,
  p: Product,
  ownerId: string,
  startAt: number,
  durationMs: number,
  until: number,
  opts: { volume?: number; ownerMin?: number } = {},
): Lot {
  const startPrice = startPriceFor(p);
  const step = niceStep(startPrice);
  const lot: Lot = {
    id: `lot-${++db.seq}`,
    number: ++db.lotSeq,
    productId: p.id,
    ownerId,
    startPrice,
    step,
    startAt,
    endAt: startAt + durationMs,
    participants: [],
    volume: opts.volume ?? volumeFor(p.unit),
    fillMs: durationMs * rand(0.55, 1.25),
    bids: [{ id: `bid-${++db.seq}`, supplierId: ownerId, price: startPrice, ts: startAt }],
    orders: [],
    waitlist: [],
    returned: 0,
    settled: false,
  };
  lot.participants.push({ supplierId: ownerId, minPrice: opts.ownerMin ?? botMinFor(lot), status: 'auto' });

  let bots = sellersOf(db, p.id);
  if (bots.length < 3) bots = db.accounts.filter((a) => a.role === 'supplier' && a.bot);
  const buyers = db.accounts.filter((a) => a.role === 'buyer' && a.bot);
  const stop = Math.min(until, lot.endAt - 1000);
  let t = startAt + randInt(3000, 9000);
  while (t < stop) {
    const cur = lot.bids[lot.bids.length - 1];
    const s = pick(bots.filter((b) => b.id !== cur.supplierId));
    let part = participant(lot, s.id);
    if (!part) {
      part = { supplierId: s.id, minPrice: botMinFor(lot), status: 'auto' };
      lot.participants.push(part);
    }
    const next = Math.max(part.minPrice, cur.price - step * randInt(1, 3));
    if (next <= cur.price - step) lot.bids.push({ id: `bid-${++db.seq}`, supplierId: s.id, price: next, ts: t });

    const left = lot.volume - lot.orders.reduce((x, o) => x + o.qty, 0);
    if (left > 0 && Math.random() < 0.5) {
      const b = pick(buyers);
      if (!lot.orders.some((o) => o.buyerId === b.id)) {
        lot.orders.push({ id: `ord-${++db.seq}`, buyerId: b.id, qty: Math.min(left, randomQty()), ts: t });
      }
    }
    t += randInt(4000, 12000);
  }
  return lot;
}

export function createSeed(now = Date.now()): DB {
  const db: DB = {
    v: DB_VERSION,
    seq: 0,
    lotSeq: 1040,
    products: structuredClone(products),
    accounts: structuredClone(humans).map((a) => ({ ...a, joinedAt: now - 3_600_000 })),
    lots: [],
    feed: [],
    notices: [],
    saleEndsAt: now + (2 * 24 + 14) * 3_600_000,
  };
  for (let i = 0; i < START_BOT_SUPPLIERS; i++) makeBot(db, 'supplier', now - randInt(60, 3600) * 1000);
  for (let i = 0; i < START_BOT_BUYERS; i++) makeBot(db, 'buyer', now - randInt(60, 3600) * 1000);
  const P = (id: string) => db.products.find((p) => p.id === id)!;
  const bot = (pid: string) => pick(sellersOf(db, pid).length ? sellersOf(db, pid) : db.accounts.filter((a) => a.role === 'supplier' && a.bot)).id;
  const withOrder = (lot: Lot, buyerId: string, qty: number, ts: number) => {
    lot.orders.push({ id: `ord-${++db.seq}`, buyerId, qty, ts });
    lot.volume = Math.max(lot.volume, lot.orders.reduce((x, o) => x + o.qty, 0) + (lot.endAt > now ? 10 : 0));
  };

  // Two finished lots, so invoices are visible immediately.
  // The first one is fully closed: the demo buyer paid, some bots refused or let the invoice expire.
  const done1 = makeLot(db, P('p-coffee'), bot('p-coffee'), now - 9 * 60_000, 4 * 60_000, now);
  withOrder(done1, 'b-1', 1, done1.startAt + 60_000);
  done1.settled = true;
  settleLot(db, done1);
  for (const o of done1.orders) {
    if (o.buyerId === 'b-1') closeOrder(db, done1, o, 'paid', done1.endAt + 40_000);
    else if (o.plan === 'ghost') closeOrder(db, done1, o, 'expired', o.payBy!);
    else closeOrder(db, done1, o, o.plan === 'pay' ? 'paid' : 'refused', o.actAt!);
  }
  // The second one ended a moment ago: invoices are waiting for payment right now, late buyers are queuing.
  const done2 = makeLot(db, P('p-buds'), 's-1', now - 200_000, 180_000, now, { ownerMin: 17990 });
  withOrder(done2, 'b-1', 2, done2.startAt + 90_000);
  withOrder(done2, 'b-2', 1, done2.startAt + 100_000);
  // The demo seller s-1 wins it at the last moment, so the seller's payment view has data right away.
  const last = done2.bids[done2.bids.length - 1];
  if (last.supplierId !== 's-1') done2.bids.push({ id: `bid-${++db.seq}`, supplierId: 's-1', price: last.price - done2.step, ts: done2.endAt - 4_000 });
  done2.settled = true;
  settleLot(db, done2);
  for (const b of db.accounts.filter((a) => a.role === 'buyer' && a.bot && !done2.orders.some((o) => o.buyerId === a.id)).slice(0, 4)) {
    done2.waitlist.push({ buyerId: b.id, qty: randomQty(), ts: done2.endAt + randInt(1, 15) * 1000 });
  }
  db.lots.push(done1, done2);

  // Running lots at different stages. The demo sellers own two of them.
  const live: [string, string | null, number, number][] = [
    ['p-phone', null, 150, 240],
    ['p-tv', 's-2', 40, 210],
    ['p-robot', null, 200, 300],
    ['p-sneakers', 's-3', 95, 180],
    ['p-console', null, 15, 200],
    ['p-scooter', null, 120, 270],
  ];
  for (const [pid, owner, elapsedS, durS] of live) {
    const p = P(pid);
    db.lots.push(makeLot(db, p, owner ?? bot(pid), now - elapsedS * 1000, durS * 1000, now, owner ? { ownerMin: suggestedMin(startPriceFor(p)) } : {}));
  }
  // Demo buyer 1 already holds items in one running lot.
  withOrder(db.lots[2], 'b-1', 1, now - 30_000);

  // Pre-fill the live feed from the generated history.
  const events = db.lots.flatMap((l) =>
    l.orders.map((o) => ({ ts: o.ts, kind: 'order' as const, lotId: l.id, key: 'feed.order', params: { who: o.buyerId, qty: o.qty, product: l.productId } })),
  );
  for (const e of events.filter((e) => e.ts <= now).sort((a, b) => b.ts - a.ts).slice(0, 20)) {
    db.feed.push({ id: `f-${++db.seq}`, ...e });
  }
  return db;
}
