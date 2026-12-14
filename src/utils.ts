import { localeOf, t } from './i18n';
import type { Account, DB, FeedKind, Lot, MsgParams, Order } from './types';

// Formatters follow the current UI language; they are created once per locale.
function cached<T>(make: (locale: string) => T): () => T {
  const cache = new Map<string, T>();
  return () => {
    const loc = localeOf();
    let f = cache.get(loc);
    if (!f) cache.set(loc, (f = make(loc)));
    return f;
  };
}
const rub = cached((l) => new Intl.NumberFormat(l, { style: 'currency', currency: 'RUB', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }));
const num = cached((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 2 }));
const pctFmt = cached((l) => new Intl.NumberFormat(l, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const timeFmt = cached((l) => new Intl.DateTimeFormat(l, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
const dateFmt = cached((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'long', year: 'numeric' }));

export const money = (v: number) => rub().format(v);
export const fmtNum = (v: number) => num().format(v);
export const fmtTime = (ts: number) => timeFmt().format(ts);
export const fmtDate = (ts: number) => dateFmt().format(ts);
export const pct = (v: number) => pctFmt().format(v);

export function countdown(ms: number): string {
  if (ms <= 0) return '00:00';
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** A "round" bid step of roughly 0.5% of the start price: 310 → 400, 5.75 → 6. */
export function niceStep(startPrice: number): number {
  const raw = Math.max(1, startPrice * 0.005);
  const mag = 10 ** Math.floor(Math.log10(raw));
  return Math.ceil(raw / mag) * mag;
}

export function roundTo(v: number, step: number) {
  return Math.round(v / step) * step;
}

// ---------- lot helpers ----------

export const isActive = (lot: Lot, now: number) => now < lot.endAt;
export const currentPrice = (lot: Lot) => lot.bids[lot.bids.length - 1]?.price ?? lot.startPrice;
export const leaderId = (lot: Lot) => lot.bids[lot.bids.length - 1]?.supplierId ?? lot.ownerId;
export const supplierCount = (lot: Lot) => new Set(lot.bids.map((b) => b.supplierId)).size;
export const savings = (lot: Lot) => (lot.startPrice - currentPrice(lot)) / lot.startPrice;
/** Order still holds its units (reserved, waiting for payment or paid). */
export const holds = (o: Order) => o.status !== 'refused' && o.status !== 'expired';
export const totalQty = (lot: Lot) => lot.orders.reduce((s, o) => s + (holds(o) ? o.qty : 0), 0);
export const minAllowedBid = (lot: Lot) => currentPrice(lot) - lot.step;
export const remaining = (lot: Lot) => Math.max(0, lot.volume - totalQty(lot));

export const product = (db: DB, id: string) => db.products.find((p) => p.id === id)!;
// With ~1000 accounts, look-ups go through a per-snapshot index instead of a linear search.
const accountIndex = new WeakMap<DB, Map<string, Account>>();
export function account(db: DB, id: string): Account {
  let idx = accountIndex.get(db);
  if (!idx || idx.size !== db.accounts.length) {
    idx = new Map(db.accounts.map((a) => [a.id, a]));
    accountIndex.set(db, idx);
  }
  return idx.get(id)!;
}

export interface Invoice {
  number: string;
  issuedAt: number;
  lot: Lot;
  order: Order;
  unitPrice: number;
  total: number;
  vat: number;
  saved: number;
  supplierId: string;
}

/** Invoices exist only for finished lots: final (lowest) price × requested quantity. */
/** `regularPrice` is what the item cost before the sale; savings are counted against it. */
export function invoiceFor(lot: Lot, order: Order, regularPrice = lot.startPrice): Invoice {
  const unitPrice = currentPrice(lot);
  const total = unitPrice * order.qty;
  const idx = lot.orders.indexOf(order) + 1;
  return {
    number: `${t('invoice.prefix')}-${lot.number}-${String(idx).padStart(2, '0')}`,
    issuedAt: order.fromWaitlist ? Math.max(order.ts, lot.endAt) : lot.endAt,
    lot,
    order,
    unitPrice,
    total,
    vat: Math.round((total * 20) / 120),
    saved: Math.max(0, regularPrice - unitPrice) * order.qty,
    supplierId: leaderId(lot),
  };
}

/** The running lot of a product, or else its most recent one. */
export function latestLot(db: DB, productId: string, now: number): Lot | undefined {
  const lots = db.lots.filter((l) => l.productId === productId);
  return lots.find((l) => isActive(l, now)) ?? lots.sort((a, b) => b.startAt - a.startAt)[0];
}

/** Black Friday discount against the product's regular price. */
export const discount = (lot: Lot, regularPrice: number) => Math.max(0, 1 - currentPrice(lot) / regularPrice);

export function pushFeed(d: DB, kind: FeedKind, lotId: string, key: string, params: MsgParams, ts = Date.now()) {
  d.feed.unshift({ id: `f-${++d.seq}`, ts, kind, lotId, key, params });
  d.feed.length = Math.min(d.feed.length, 60);
}

// ---------- payments ----------

/** The buyer's latest order on a lot (a buyer may have a refused one and a new one from the waiting list). */
export const orderOf = (lot: Lot, buyerId: string): Order | undefined =>
  [...lot.orders].reverse().find((o) => o.buyerId === buyerId);

export interface PaymentSummary {
  paid: number;
  pending: number;
  refused: number;
  expired: number;
  returned: number;
  /** Earliest payment deadline among pending invoices. */
  nextDeadline: number | null;
  revenue: number;
  /** Every invoice is either paid or closed: the result is final. */
  final: boolean;
}

export function paymentSummary(lot: Lot): PaymentSummary {
  const s: PaymentSummary = { paid: 0, pending: 0, refused: 0, expired: 0, returned: lot.returned, nextDeadline: null, revenue: 0, final: true };
  for (const o of lot.orders) {
    if (o.status === 'paid') s.paid += o.qty;
    else if (o.status === 'refused') s.refused += o.qty;
    else if (o.status === 'expired') s.expired += o.qty;
    else {
      s.pending += o.qty;
      s.final = false;
      if (o.payBy && (s.nextDeadline === null || o.payBy < s.nextDeadline)) s.nextDeadline = o.payBy;
    }
  }
  s.revenue = s.paid * currentPrice(lot);
  return s;
}

/** Buyer reliability, 0..1; null for a buyer without history. */
export function reliability(a: Account): number | null {
  const paid = a.paid ?? 0;
  const failed = a.failed ?? 0;
  return paid + failed ? paid / (paid + failed) : null;
}

export function reliabilityLabel(a: Account): { text: string; tone: 'good' | 'warn' | 'bad' | 'new' } {
  const r = reliability(a);
  if (r === null) return { text: t('rating.new'), tone: 'new' };
  const p = { pct: `${Math.round(r * 100)}%` };
  if (r >= 0.9) return { text: t('rating.good', p), tone: 'good' };
  if (r >= 0.7) return { text: t('rating.warn', p), tone: 'warn' };
  return { text: t('rating.bad', p), tone: 'bad' };
}

export const isBlocked = (a: Account, now: number) => (a.blockedUntil ?? 0) > now;
