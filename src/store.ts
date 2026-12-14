import { useSyncExternalStore } from 'react';
import { createSeed, DB_VERSION, LOT_MAX_MS, LOT_MIN_MS, MAX_PER_BUYER } from './seed';
import { closeOrder, release } from './payments';
import type { DB, Lot, Product, Session } from './types';
import { t as tr } from './i18n';
import { account, currentPrice, fmtTime, holds, isActive, isBlocked, leaderId, money, niceStep, orderOf, product, pushFeed, remaining } from './utils';

export { pushFeed };

const KEY = 'reverse-auction-demo:db';
const SESSION_KEY = 'reverse-auction-demo:session';

// ---------------------------------------------------------------------------
// Persistence. Every mutation re-reads localStorage first, so several open tabs
// (and the simulation running in one of them) don't overwrite each other.
// ---------------------------------------------------------------------------

function read(): DB | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const db = JSON.parse(raw) as DB;
    return db.v === DB_VERSION ? db : null;
  } catch {
    return null;
  }
}

function write(db: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full or disabled: keep working in memory */
  }
}

let db: DB = read() ?? createSeed();
write(db);

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    db = read() ?? createSeed();
    emit();
  } else if (e.key === SESSION_KEY || e.key === null) {
    session = readSession();
    sessionListeners.forEach((l) => l());
  }
});

export const useDB = () => useSyncExternalStore(subscribe, () => db);
export const getDB = () => db;

export function update(fn: (draft: DB) => void) {
  const draft = structuredClone(read() ?? db);
  fn(draft);
  db = draft;
  write(db);
  emit();
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(SESSION_KEY);
  db = createSeed();
  write(db);
  session = defaultSession();
  emit();
  sessionListeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// Session (current role / demo account)
// ---------------------------------------------------------------------------

const defaultSession = (): Session => ({ role: 'buyer', buyerId: 'b-1', supplierId: 's-1' });

function readSession(): Session {
  try {
    return { ...defaultSession(), ...JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}') };
  } catch {
    return defaultSession();
  }
}

let session = readSession();
const sessionListeners = new Set<() => void>();

export const useSession = () =>
  useSyncExternalStore(
    (l) => {
      sessionListeners.add(l);
      return () => sessionListeners.delete(l);
    },
    () => session,
  );

export function setSession(patch: Partial<Session>) {
  session = { ...session, ...patch };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  sessionListeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// Shared clock: one interval for every countdown on the page.
// ---------------------------------------------------------------------------

let now = Date.now();
const clockListeners = new Set<() => void>();
// Ticks once a second, on the second boundary: countdowns show whole seconds, so more often only costs renders.
function tickClock() {
  now = Date.now();
  clockListeners.forEach((l) => l());
  setTimeout(tickClock, 1000 - (Date.now() % 1000) + 5);
}
setTimeout(tickClock, 1000 - (Date.now() % 1000) + 5);

export const useNow = () =>
  useSyncExternalStore(
    (l) => {
      clockListeners.add(l);
      return () => clockListeners.delete(l);
    },
    () => now,
  );

// ---------------------------------------------------------------------------
// Actions. They throw Error with a user-facing (Russian) message.
// ---------------------------------------------------------------------------

function findLot(d: DB, lotId: string): Lot {
  const lot = d.lots.find((l) => l.id === lotId);
  if (!lot) throw new Error(tr('errors.lotNotFound'));
  return lot;
}

/**
 * One step of reverse proxy bidding for a participant: undercut the leader by one step,
 * but never below the participant's minimum. Returns true if a bid was placed.
 */
export function autoBid(d: DB, lot: Lot, supplierId: string, ts = Date.now(), steps = 1): boolean {
  const part = lot.participants.find((p) => p.supplierId === supplierId);
  if (!part || part.status !== 'auto' || leaderId(lot) === supplierId) return false;
  const next = Math.max(part.minPrice, currentPrice(lot) - lot.step * steps);
  if (next > currentPrice(lot) - lot.step) return false;
  lot.bids.push({ id: `bid-${++d.seq}`, supplierId, price: next, ts });
  return true;
}

function readNotices(d: DB, lotId: string, supplierId: string) {
  for (const n of d.notices) if (n.lotId === lotId && n.accountId === supplierId && n.kind === 'below-min') n.read = true;
}

function checkMin(lot: Lot, minPrice: number) {
  if (!Number.isFinite(minPrice) || minPrice <= 0) throw new Error(tr('errors.minRequired'));
  if (minPrice > currentPrice(lot) - lot.step)
    throw new Error(tr('errors.minTooHigh', { price: money(currentPrice(lot) - lot.step) }));
}

/** Join someone else's auction (or update your minimum and continue after a notice). */
export function setMinPrice(lotId: string, supplierId: string, minPrice: number) {
  update((d) => {
    const lot = findLot(d, lotId);
    if (!isActive(lot, Date.now())) throw new Error(tr('errors.ended'));
    const sup = account(d, supplierId);
    if (!sup.productIds.includes(lot.productId)) throw new Error(tr('errors.notYourProduct'));
    const min = Math.round(minPrice);
    const part = lot.participants.find((p) => p.supplierId === supplierId);
    if (leaderId(lot) !== supplierId) checkMin(lot, min);
    if (part) {
      part.minPrice = min;
      part.status = 'auto';
    } else {
      lot.participants.push({ supplierId, minPrice: min, status: 'auto' });
    }
    readNotices(d, lotId, supplierId);
    autoBid(d, lot, supplierId); // respond right away
  });
}

export function leaveAuction(lotId: string, supplierId: string) {
  update((d) => {
    const lot = findLot(d, lotId);
    const part = lot.participants.find((p) => p.supplierId === supplierId);
    if (part) part.status = 'out';
    readNotices(d, lotId, supplierId);
  });
}

export function dismissNotice(id: string) {
  update((d) => {
    const n = d.notices.find((x) => x.id === id);
    if (n) n.read = true;
  });
}

export function dismissAllNotices(accountId: string) {
  update((d) => {
    for (const n of d.notices) if (n.accountId === accountId) n.read = true;
  });
}

function blockedCheck(d: DB, buyerId: string) {
  const b = account(d, buyerId);
  if (isBlocked(b, Date.now()))
    throw new Error(tr('errors.blocked', { time: fmtTime(b.blockedUntil!) }));
}

export function requestOrder(lotId: string, buyerId: string, qty: number) {
  update((d) => {
    const lot = findLot(d, lotId);
    if (!isActive(lot, Date.now())) throw new Error(tr('errors.onlyDuring'));
    if (!Number.isFinite(qty) || qty <= 0) throw new Error(tr('errors.qtyPositive'));
    blockedCheck(d, buyerId);
    const p = product(d, lot.productId);
    const existing = lot.orders.find((o) => o.buyerId === buyerId && holds(o));
    const free = remaining(lot) + (existing?.qty ?? 0);
    if (free <= 0) throw new Error(tr('errors.soldOut'));
    if (qty > free) throw new Error(tr('errors.onlyLeft', { count: free }));
    if (qty > MAX_PER_BUYER) throw new Error(tr('errors.perBuyer', { count: MAX_PER_BUYER }));
    if (!Number.isInteger(qty)) throw new Error(tr('errors.qtyInteger'));
    if (existing) {
      const freed = existing.qty - qty;
      existing.qty = qty;
      existing.ts = Date.now();
      if (freed > 0) release(d, lot, freed, Date.now());
    } else {
      lot.orders.push({ id: `ord-${++d.seq}`, buyerId, qty, ts: Date.now() });
    }
    lot.waitlist = lot.waitlist.filter((w) => w.buyerId !== buyerId);
    pushFeed(d, 'order', lot.id, 'feed.order', { who: buyerId, qty, product: p.id });
  });
}

export function cancelOrder(lotId: string, buyerId: string) {
  update((d) => {
    const lot = findLot(d, lotId);
    if (!isActive(lot, Date.now())) throw new Error(tr('errors.endedRefuseOnly'));
    const o = lot.orders.find((x) => x.buyerId === buyerId && holds(x));
    if (!o) return;
    lot.orders = lot.orders.filter((x) => x !== o);
    release(d, lot, o.qty, Date.now()); // the waiting list gets the units first
  });
}

function pendingOrder(d: DB, lotId: string, buyerId: string) {
  const lot = findLot(d, lotId);
  const o = orderOf(lot, buyerId);
  if (!o || o.status !== 'pending') {
    if (o?.status === 'expired') throw new Error(tr('errors.payExpired'));
    throw new Error(tr('errors.closed'));
  }
  if (o.payBy && Date.now() >= o.payBy) throw new Error(tr('errors.payExpired'));
  return { lot, o };
}

export function payOrder(lotId: string, buyerId: string) {
  update((d) => {
    const { lot, o } = pendingOrder(d, lotId, buyerId);
    closeOrder(d, lot, o, 'paid', Date.now());
    pushFeed(d, 'order', lot.id, 'feed.paid', { who: buyerId, qty: o.qty, product: lot.productId });
  });
}

export function refuseOrder(lotId: string, buyerId: string) {
  update((d) => {
    const { lot, o } = pendingOrder(d, lotId, buyerId);
    closeOrder(d, lot, o, 'refused', Date.now());
  });
}

/** Too late for the volume: queue up for units that other buyers may refuse. */
export function joinWaitlist(lotId: string, buyerId: string, qty: number) {
  update((d) => {
    const lot = findLot(d, lotId);
    const t = Date.now();
    blockedCheck(d, buyerId);
    if (!Number.isInteger(qty) || qty <= 0) throw new Error(tr('errors.qtyInteger'));
    if (qty > MAX_PER_BUYER) throw new Error(tr('errors.perBuyer', { count: MAX_PER_BUYER }));
    const mine = orderOf(lot, buyerId);
    if (mine && holds(mine)) throw new Error(tr('errors.alreadyYours'));
    if (isActive(lot, t) && remaining(lot) > 0) throw new Error(tr('errors.stillAvailable'));
    if (!isActive(lot, t) && !lot.orders.some((o) => o.status === 'pending')) throw new Error(tr('errors.waitlistClosed'));
    const w = lot.waitlist.find((x) => x.buyerId === buyerId);
    if (w) w.qty = qty;
    else lot.waitlist.push({ buyerId, qty, ts: t });
  });
}

export function leaveWaitlist(lotId: string, buyerId: string) {
  update((d) => {
    const lot = findLot(d, lotId);
    lot.waitlist = lot.waitlist.filter((w) => w.buyerId !== buyerId);
  });
}

function openLot(d: DB, supplierId: string, productId: string, startPrice: number, minPrice: number, durationMs: number, volume: number): Lot {
  const t = Date.now();
  const p = product(d, productId);
  const sup = account(d, supplierId);
  if (!sup.productIds.includes(productId)) throw new Error(tr('errors.notInRange'));
  const running = d.lots.find((l) => l.productId === productId && isActive(l, t));
  if (running) throw new Error(tr('errors.alreadyRunning', { number: String(running.number) }));
  if (!Number.isFinite(startPrice) || startPrice <= 0) throw new Error(tr('errors.startRequired'));
  if (!Number.isFinite(volume) || volume <= 0) throw new Error(tr('errors.volumeRequired'));
  if (!Number.isFinite(minPrice) || minPrice <= 0) throw new Error(tr('errors.minRequired'));
  if (minPrice >= startPrice) throw new Error(tr('errors.minBelowStart'));
  const price = Math.round(startPrice);
  const duration = Math.min(LOT_MAX_MS, Math.max(LOT_MIN_MS, durationMs));
  const lot: Lot = {
    id: `lot-${++d.seq}`,
    number: ++d.lotSeq,
    productId,
    ownerId: supplierId,
    startPrice: price,
    step: niceStep(price),
    startAt: t,
    endAt: t + duration,
    participants: [{ supplierId, minPrice: Math.round(minPrice), status: 'auto' }],
    volume: Math.round(volume),
    fillMs: duration * (0.55 + Math.random() * 0.7),
    bids: [{ id: `bid-${++d.seq}`, supplierId, price, ts: t }],
    orders: [],
    waitlist: [],
    returned: 0,
    settled: false,
  };
  d.lots.unshift(lot);
  pushFeed(d, 'lot', lot.id, 'feed.lot', { who: sup.id, product: p.id, price });
  return lot;
}

export function createLot(supplierId: string, productId: string, startPrice: number, minPrice: number, durationMs: number, volume: number): string {
  let id = '';
  update((d) => {
    id = openLot(d, supplierId, productId, startPrice, minPrice, durationMs, volume).id;
  });
  return id;
}

/** Units nobody paid for go back to the winner, who can put them up again right away. */
export function relaunchLeftover(lotId: string, supplierId: string, durationMs: number): string {
  let id = '';
  update((d) => {
    const lot = findLot(d, lotId);
    if (leaderId(lot) !== supplierId) throw new Error(tr('errors.leftoverWinner'));
    if (!lot.returned) throw new Error(tr('errors.noReturned'));
    if (lot.relaunched) throw new Error(tr('errors.relaunched'));
    const fresh = openLot(d, supplierId, lot.productId, lot.startPrice, currentPrice(lot), durationMs, lot.returned);
    lot.relaunched = true;
    for (const n of d.notices) if (n.lotId === lot.id && n.accountId === supplierId) n.read = true;
    id = fresh.id;
  });
  return id;
}

export function addProduct(supplierId: string, data: Omit<Product, 'id'>): string {
  let id = '';
  update((d) => {
    const name = data.name.trim();
    if (name.length < 3) throw new Error(tr('errors.nameShort'));
    const existing = d.products.find((p) => p.name.toLowerCase() === name.toLowerCase());
    const p = existing ?? { ...data, name, id: `p-${++d.seq}` };
    if (!existing) d.products.push(p);
    const sup = account(d, supplierId);
    if (!sup.productIds.includes(p.id)) sup.productIds.push(p.id);
    id = p.id;
  });
  return id;
}

export function toggleAssortment(supplierId: string, productId: string) {
  update((d) => {
    const sup = account(d, supplierId);
    sup.productIds = sup.productIds.includes(productId)
      ? sup.productIds.filter((x) => x !== productId)
      : [...sup.productIds, productId];
  });
}
