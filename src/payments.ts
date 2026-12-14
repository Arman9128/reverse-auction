import type { Account, DB, Lot, MsgParams, NoticeKind, Order } from './types';
import { account, isActive, isBlocked, leaderId, pushFeed, reliability } from './utils';

/**
 * What happens after an auction: invoices wait for payment, refusals and expired invoices
 * pass the units to the waiting list (or back to the winning seller), buyers earn a reliability rating.
 * In real life the payment window would be 24 hours; the demo compresses it to five minutes.
 */
export const PAY_MS = 5 * 60_000;
export const BLOCK_MS = 3 * 60_000;
export const STRIKES_TO_BLOCK = 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Notices are stored as a translation key + params, so they show in the reader's language. */
export function notify(
  d: DB,
  accountId: string,
  kind: NoticeKind,
  lot: Lot,
  key: string,
  params: MsgParams,
  t: number,
  extra: { price?: number; minPrice?: number } = {},
) {
  if (account(d, accountId).bot) return; // only people get notifications
  d.notices.unshift({ id: `n-${++d.seq}`, kind, accountId, lotId: lot.id, ts: t, key, params, read: false, ...extra });
  d.notices.length = Math.min(d.notices.length, 120);
}

/** Bot buyers decide in advance how they treat an invoice: unreliable ones are likelier to walk away. */
function planFor(d: DB, o: Order, from: number) {
  const buyer = account(d, o.buyerId);
  if (!buyer.bot) return;
  const r = reliability(buyer);
  const failChance = r === null ? 0.15 : r < 0.7 ? 0.45 : r < 0.9 ? 0.2 : 0.1;
  const x = Math.random();
  if (x >= failChance) {
    o.plan = 'pay';
    o.actAt = from + rand(4_000, 150_000);
  } else if (x < failChance * 0.4) {
    o.plan = 'refuse';
    o.actAt = from + rand(5_000, 120_000);
  } else {
    o.plan = 'ghost'; // never pays: the invoice expires
  }
}

/** Auction is over: every reservation becomes an invoice waiting for payment. */
export function settleLot(d: DB, lot: Lot) {
  for (const o of lot.orders) {
    if (o.status) continue;
    o.status = 'pending';
    o.payBy = lot.endAt + PAY_MS;
    planFor(d, o, lot.endAt);
  }
}

/** Give freed units to the waiting list, in order of arrival. Returns how many found a new buyer. */
export function release(d: DB, lot: Lot, qty: number, t: number): number {
  const active = isActive(lot, t);
  const product = lot.productId;
  let left = qty;
  while (left > 0 && lot.waitlist.length) {
    const w = lot.waitlist.shift()!;
    const buyer = account(d, w.buyerId);
    if (isBlocked(buyer, t)) continue;
    const give = Math.min(w.qty, left);
    left -= give;
    const o: Order = { id: `ord-${++d.seq}`, buyerId: w.buyerId, qty: give, ts: t, fromWaitlist: true };
    if (!active) {
      o.status = 'pending';
      o.payBy = t + PAY_MS;
      planFor(d, o, t);
    }
    lot.orders.push(o);
    pushFeed(d, 'order', lot.id, 'feed.fromWaitlist', { who: buyer.id, qty: give, product }, t);
    notify(d, w.buyerId, 'offer', lot, active ? 'notice.offerLive' : 'notice.offerPay', { product, qty: give, minutes: PAY_MS / 60_000 }, t);
  }
  if (!active) lot.returned += left;
  return qty - left;
}

/** Close an invoice: paid, refused by the buyer or expired. Updates the buyer's rating and passes units on. */
export function closeOrder(d: DB, lot: Lot, o: Order, status: 'paid' | 'refused' | 'expired', t: number) {
  o.status = status;
  o.closedAt = t;
  delete o.plan;
  delete o.actAt;
  const buyer: Account = account(d, o.buyerId);
  const product = lot.productId;
  if (status === 'paid') {
    buyer.paid = (buyer.paid ?? 0) + 1;
    buyer.strikes = 0;
    return;
  }
  buyer.failed = (buyer.failed ?? 0) + 1;
  buyer.strikes = (buyer.strikes ?? 0) + 1;
  if (buyer.strikes >= STRIKES_TO_BLOCK) {
    buyer.strikes = 0;
    buyer.blockedUntil = t + BLOCK_MS;
    lot.waitlist = lot.waitlist.filter((w) => w.buyerId !== buyer.id);
    notify(d, buyer.id, 'blocked', lot, 'notice.blocked', { minutes: BLOCK_MS / 60_000 }, t);
  }
  const passed = release(d, lot, o.qty, t);
  const back = o.qty - passed;
  pushFeed(d, 'order', lot.id, status === 'refused' ? 'feed.refused' : 'feed.expired', { who: buyer.id, qty: o.qty, product }, t);
  // Key tells what happened (refused / not paid) and where the units went (waiting list / back / both).
  const where = passed && back ? 'Split' : passed ? 'Passed' : 'Back';
  notify(
    d,
    leaderId(lot),
    back ? 'returned' : status,
    lot,
    `notice.${status === 'refused' ? 'refused' : 'expired'}${where}`,
    { product, who: buyer.id, qty: o.qty, price: lot.bids[lot.bids.length - 1].price, passed, back },
    t,
  );
}

/** Once every invoice is paid or closed, people still on the waiting list learn that nothing was freed. */
function closeWaitlist(d: DB, lot: Lot, t: number) {
  if (!lot.waitlist.length || lot.orders.some((o) => o.status === 'pending')) return;
  for (const w of lot.waitlist) notify(d, w.buyerId, 'missed', lot, 'notice.missed', { product: lot.productId }, t);
  lot.waitlist = [];
}

/** Per-second work on a finished lot: bot payments, refusals and expired invoices. */
export function tickPayments(d: DB, lot: Lot, t: number) {
  for (const o of lot.orders) {
    if (o.status !== 'pending') continue;
    if (o.payBy !== undefined && t >= o.payBy) closeOrder(d, lot, o, 'expired', t);
    else if (o.plan && o.plan !== 'ghost' && o.actAt !== undefined && t >= o.actAt) closeOrder(d, lot, o, o.plan === 'pay' ? 'paid' : 'refused', t);
  }
  closeWaitlist(d, lot, t);
}
