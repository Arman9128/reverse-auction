import { avgQty, botMinFor, LOT_MAX_MS, LOT_MIN_MS, makeBot, makeLot, MAX_BOT_BUYERS, MAX_BOT_SUPPLIERS, participant, randomQty, sellersOf } from './seed';
import { notify, settleLot, tickPayments } from './payments';
import { autoBid, pushFeed, update } from './store';
import type { Account, DB, Lot } from './types';
import { account, currentPrice, isActive, isBlocked, leaderId, pick, product, rand, randInt, remaining, roundTo } from './utils';

/**
 * Bot market. Only one open tab drives it (a simple lease in localStorage);
 * the others receive changes through the `storage` event.
 */
const LEADER_KEY = 'reverse-auction-demo:leader';
const TAB_ID = Math.random().toString(36).slice(2);
const TICK_MS = 1000;
const TARGET_ACTIVE = 8;
const KEEP_FINISHED = 24;

function isLeader(): boolean {
  const t = Date.now();
  try {
    const cur = JSON.parse(localStorage.getItem(LEADER_KEY) ?? 'null') as { id: string; ts: number } | null;
    if (!cur || cur.id === TAB_ID || t - cur.ts > 3500) {
      localStorage.setItem(LEADER_KEY, JSON.stringify({ id: TAB_ID, ts: t }));
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function tick() {
  if (!isLeader()) return;
  const t = Date.now();
  update((d) => {
    growPlatform(d, t);
    const botSuppliers = d.accounts.filter((a) => a.role === 'supplier' && a.bot);
    const botBuyers = d.accounts.filter((a) => a.role === 'buyer' && a.bot && !isBlocked(a, t));

    for (const lot of d.lots) {
      if (!isActive(lot, t)) {
        if (!lot.settled && t >= lot.endAt) {
          lot.settled = true;
          const win = account(d, leaderId(lot));
          const p = product(d, lot.productId);
          pushFeed(d, 'end', lot.id, 'feed.end', { product: p.id, who: win.id, price: currentPrice(lot) }, lot.endAt);
          for (const n of d.notices) if (n.lotId === lot.id && n.kind === 'below-min') n.read = true;
          settleLot(d, lot);
        }
        if (lot.settled) {
          tickPayments(d, lot, t);
          // Late bot shoppers queue up while invoices are still open.
          lateWaiters(lot, botBuyers, t, 0.04);
        }
        continue;
      }
      const p = product(d, lot.productId);
      const left = lot.endAt - t;

      // Suppliers: reverse proxy bidding. Bot sellers of this product join over time, each with a private minimum.
      const newcomers = sellersOf(d, lot.productId).filter((s) => !participant(lot, s.id));
      if (newcomers.length && Math.random() < 0.1) {
        lot.participants.push({ supplierId: pick(newcomers).id, minPrice: botMinFor(lot), status: 'auto' });
      }
      const leader = leaderId(lot);
      const able = lot.participants.filter(
        (pp) => pp.status === 'auto' && pp.supplierId !== leader && pp.minPrice <= currentPrice(lot) - lot.step,
      );
      const people = able.filter((pp) => !account(d, pp.supplierId).bot);
      const bots = able.filter((pp) => account(d, pp.supplierId).bot);
      if (people.length && Math.random() < 0.5) {
        // A person's auto-bid answers quickly, one step at a time.
        autoBid(d, lot, pick(people).supplierId, t);
      } else if (bots.length && Math.random() < (left < 30_000 ? 0.32 : 0.12) + Math.min(0.14, bots.length * 0.01)) {
        autoBid(d, lot, pick(bots).supplierId, t, randInt(1, left < 30_000 ? 2 : 3));
      }
      for (const pp of lot.participants) {
        if (pp.supplierId === leaderId(lot) || pp.status !== 'auto' || pp.minPrice <= currentPrice(lot) - lot.step) continue;
        if (account(d, pp.supplierId).bot) {
          // Now and then a bot decides to go lower too.
          if (Math.random() < 0.004) pp.minPrice = roundTo(pp.minPrice * rand(0.93, 0.97), lot.step);
        } else {
          // A person's minimum is beaten: pause and ask them whether to continue.
          pp.status = 'paused';
          notify(d, pp.supplierId, 'below-min', lot, 'notice.belowMin', { product: p.id, price: currentPrice(lot), min: pp.minPrice }, t, {
            price: currentPrice(lot),
            minPrice: pp.minPrice,
          });
        }
      }

      // Buyers: they race for a limited volume. The pace is tuned per lot (fillMs) and grows with the number of buyers.
      const rem = remaining(lot);
      if (rem > 0 && botBuyers.length) {
        const ordersPerSec = lot.volume / (lot.fillMs / 1000) / avgQty(p.unit);
        const crowd = Math.min(1, botBuyers.length / 300);
        if (Math.random() < Math.min(0.9, ordersPerSec * (0.35 + 0.65 * crowd))) {
          let buyer = pick(botBuyers);
          for (let i = 0; i < 8 && lot.orders.some((o) => o.buyerId === buyer.id); i++) buyer = pick(botBuyers);
          if (!lot.orders.some((o) => o.buyerId === buyer.id)) {
            let qty = Math.min(rem, randomQty(p.unit));
            if (rem - qty < avgQty(p.unit) * 0.3) qty = rem; // don't leave crumbs
            lot.orders.push({ id: `ord-${++d.seq}`, buyerId: buyer.id, qty, ts: t });
            pushFeed(d, 'order', lot.id, 'feed.order', { who: buyer.id, qty, product: p.id }, t);
            if (qty === rem) pushFeed(d, 'order', lot.id, 'feed.soldOut', { product: p.id }, t);
          }
        }
      } else if (rem === 0) {
        lateWaiters(lot, botBuyers, t, 0.12);
      }
    }

    // Keep the catalog lively: bots open new lots on products without a running auction.
    const active = d.lots.filter((l) => isActive(l, t));
    if (active.length < TARGET_ACTIVE && Math.random() < 0.12) {
      const busy = new Set(active.map((l) => l.productId));
      const free = d.products.filter((p) => !busy.has(p.id));
      if (free.length) {
        const p = pick(free);
        const sellers = sellersOf(d, p.id);
        const owner = pick(sellers.length ? sellers : botSuppliers);
        if (owner) {
          const lot = makeLot(d, p, owner.id, t, randInt(LOT_MIN_MS, LOT_MAX_MS), t);
          d.lots.unshift(lot);
          pushFeed(d, 'lot', lot.id, 'feed.lotBot', { who: owner.id, product: p.id, qty: lot.volume, price: lot.startPrice }, t);
        }
      }
    }

    // Trim old finished lots, but never ones that involve a demo (human) account.
    const finished = d.lots.filter((l) => !isActive(l, t)).sort((a, b) => b.endAt - a.endAt);
    const drop = new Set(
      finished
        .slice(KEEP_FINISHED)
        .filter(
          (l) =>
            !l.orders.some((o) => !account(d, o.buyerId).bot || o.status === 'pending') &&
            !l.bids.some((b) => !account(d, b.supplierId).bot) &&
            !l.waitlist.some((w) => !account(d, w.buyerId).bot),
        )
        .map((l) => l.id),
    );
    if (drop.size) d.lots = d.lots.filter((l) => !drop.has(l.id));
  });
}

/** Bot buyers who came too late join the waiting list. */
function lateWaiters(lot: Lot, botBuyers: Account[], t: number, chance: number) {
  if (!botBuyers.length || lot.waitlist.length >= 20 || Math.random() >= chance) return;
  if (!isActive(lot, t) && !lot.orders.some((o) => o.status === 'pending')) return;
  const b = pick(botBuyers);
  if (lot.orders.some((o) => o.buyerId === b.id) || lot.waitlist.some((w) => w.buyerId === b.id)) return;
  lot.waitlist.push({ buyerId: b.id, qty: randomQty(), ts: t });
}

/** New bot suppliers and buyers keep joining until the platform reaches its target size. */
function growPlatform(d: DB, t: number) {
  const suppliers = d.accounts.filter((a) => a.role === 'supplier' && a.bot).length;
  if (suppliers < MAX_BOT_SUPPLIERS && Math.random() < 0.25) {
    const s = makeBot(d, 'supplier', t);
    pushFeed(d, 'join', '', 'feed.newSeller', { who: s.id, city: s.city }, t);
  }
  const buyers = d.accounts.filter((a) => a.role === 'buyer' && a.bot).length;
  if (buyers < MAX_BOT_BUYERS) {
    const n = Math.min(MAX_BOT_BUYERS - buyers, randInt(1, 5));
    for (let i = 0; i < n; i++) {
      const b = makeBot(d, 'buyer', t);
      if (Math.random() < 0.08) pushFeed(d, 'join', '', 'feed.newBuyer', { who: b.id, city: b.city }, t);
    }
    const before = Math.floor(buyers / 100);
    const after = Math.floor((buyers + n) / 100);
    if (after > before) pushFeed(d, 'join', '', 'feed.buyersMilestone', { count: after * 100 }, t);
  }
  // Every product (including ones added by people) should have at least a few bot sellers.
  const bots = d.accounts.filter((a) => a.role === 'supplier' && a.bot);
  for (const p of d.products) {
    if (sellersOf(d, p.id).length < 3) {
      const s = pick(bots.filter((b) => !b.productIds.includes(p.id)));
      if (s) s.productIds.push(p.id);
    }
  }
}

function releaseLease() {
  try {
    const cur = JSON.parse(localStorage.getItem(LEADER_KEY) ?? 'null') as { id: string } | null;
    if (cur?.id === TAB_ID) localStorage.removeItem(LEADER_KEY);
  } catch {
    /* ignore */
  }
}

let started = false;
export function startSimulation() {
  if (started) return;
  started = true;
  window.addEventListener('pagehide', releaseLease);
  tick();
  setInterval(tick, TICK_MS);
}
