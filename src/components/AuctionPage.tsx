import { useEffect, useState, type ReactNode } from 'react';
import type { Go } from '../nav';
import { cancelOrder, joinWaitlist, leaveAuction, leaveWaitlist, relaunchLeftover, requestOrder, setMinPrice, toggleAssortment, useDB, useNow, useSession } from '../store';
import type { Lot } from '../types';
import {
  account,
  countdown,
  currentPrice,
  fmtNum,
  fmtTime,
  holds,
  isActive,
  isBlocked,
  orderOf,
  paymentSummary,
  leaderId,
  money,
  pct,
  product,
  discount,
  remaining,
  supplierCount,
} from '../utils';
import { MAX_PER_BUYER } from '../seed';
import { t } from '../i18n';
import { categoryName, nameOf, productName, unitName } from '../i18n/names';
import { rich } from '../i18n/rich';
import { I } from './Icon';
import { InvoiceView } from './Invoice';
import { InvoiceStatus, PayActions, RatingBadge } from './Payment';
import { ProductImage } from './ProductImage';
import { NotFound } from './NotFound';
import { attempt, PriceChart, Status, Timer } from './ui';

export function AuctionPage({ lotId, go }: { lotId: string; go: Go }) {
  const db = useDB();
  const lot = db.lots.find((l) => l.id === lotId);
  if (!lot) {
    return (
      <NotFound go={go} title={t('lot.notFound')} text={t('lot.notFoundHint')} />
    );
  }
  return <Auction lot={lot} go={go} />;
}

function BackLink({ go }: { go: Go }) {
  return (
    <button className="ra-back" onClick={() => go({ page: 'home' })}>
      <I name="back" /> {t('lot.allProducts')}
    </button>
  );
}

function Auction({ lot, go }: { lot: Lot; go: Go }) {
  const db = useDB();
  const now = useNow();
  const session = useSession();
  const p = product(db, lot.productId);
  const active = isActive(lot, now);
  const price = currentPrice(lot);
  const n = supplierCount(lot);

  return (
    <div className="ra-page">
      <BackLink go={go} />

      <div className="ra-auction">
        <div className="ra-auction__media">
          <ProductImage product={p} large eager />
        </div>

        <div className="ra-auction__info">
          <div className="ra-muted ra-small">
            <span className="ra-bf">{t('common.blackFriday')}</span>{' '}
            {t('lot.meta', { number: String(lot.number), category: categoryName(p.category), who: nameOf(db, lot.ownerId) })}
          </div>
          <h1>{productName(p)}</h1>
          <Status lot={lot} />

          <div className="ra-pricebox">
            <div className="ra-label">{active ? t('lot.priceNow') : t('lot.priceFinal')}</div>
            <div className="ra-pricebox__row">
              <span className="ra-price ra-price--xl" key={price}>
                {money(price)}
              </span>
              <span className="ra-sale">−{pct(discount(lot, p.basePrice))}</span>
            </div>
            <div className="ra-pricebox__was">
              {rich('lot.priceWas', { regular: <s>{money(p.basePrice)}</s>, start: money(lot.startPrice) })}
            </div>
            <div className="ra-pricebox__leader">
              {active ? t('lot.leading') : t('lot.winner')}: <b>{nameOf(db, leaderId(lot))}</b>
              <span className="ra-muted"> · {t(active ? 'lot.sellersLowering' : 'lot.sellersTookPart', { count: n })}</span>
            </div>
            <Volume lot={lot} />
            <Timer lot={lot} big />
          </div>

          {session.role === 'buyer' ? (
            <BuyerAction key={session.buyerId} lot={lot} go={go} />
          ) : (
            <SupplierAction key={session.supplierId} lot={lot} />
          )}
        </div>
      </div>

      <div className="ra-auction__bottom">
        <div className="ra-stack">
          <section className="ra-box">
            <h2 className="ra-h3">{t('lot.chartTitle')}</h2>
            <PriceChart lot={lot} />
            <div className="ra-chart__legend">
              <span>{t('lot.chartStart', { price: money(lot.startPrice) })}</span>
              <span>{t(active ? 'lot.chartNow' : 'lot.chartFinal', { price: money(price) })}</span>
            </div>
          </section>
          <section className="ra-box">
            <h2 className="ra-h3">{active ? t('lot.ordersLive') : t('lot.ordersEnded')}</h2>
            {!active && <PaymentBar lot={lot} />}
            <OrderList lot={lot} />
          </section>
        </div>
        <section className="ra-box">
          <h2 className="ra-h3">{t('lot.bidsTitle')}</h2>
          <BidList lot={lot} />
        </section>
      </div>
    </div>
  );
}

function BidList({ lot }: { lot: Lot }) {
  const db = useDB();
  const { role, supplierId } = useSession();
  const items = lot.bids.map((b, i) => ({ b, prev: lot.bids[i - 1] })).reverse();
  return (
    <ol className="ra-bids" tabIndex={0} aria-label={t('lot.bidsTitle')}>
      {items.map(({ b, prev }, i) => {
        const me = role === 'supplier' && b.supplierId === supplierId;
        return (
          <li key={b.id} className={`${i === 0 ? 'is-top' : ''}${me ? ' is-me' : ''}`}>
            <span className="ra-bids__who">
              {nameOf(db, b.supplierId)}
              {me && <span className="ra-tag">{t('lot.youAuto')}</span>}
            </span>
            <span className="ra-mono ra-bids__price">{money(b.price)}</span>
            <span className="ra-bids__note">{prev ? t('lot.bidLowered', { price: money(prev.price - b.price) }) : t('lot.bidStart')}</span>
            <span className="ra-mono ra-bids__time">{fmtTime(b.ts)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Volume({ lot }: { lot: Lot }) {
  const db = useDB();
  const now = useNow();
  const unit = product(db, lot.productId).unit;
  const rem = remaining(lot);
  const share = lot.volume ? rem / lot.volume : 0;
  return (
    <div className={`ra-volume${rem === 0 ? ' is-out' : share < 0.25 ? ' is-low' : ''}`}>
      <div className="ra-volume__row">
        <span>{rem === 0 ? t('lot.soldOut') : isActive(lot, now) ? t('lot.left') : t('lot.notTaken')}</span>
        <b className="ra-mono">{t('lot.ofVolume', { left: fmtNum(rem), total: fmtNum(lot.volume), unit: unitName(unit) })}</b>
      </div>
      <div className="ra-progress ra-progress--volume">
        <div className="ra-progress__fill" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

/** After the auction: how many units are paid, waiting, refused, expired, returned to the seller. */
function PaymentBar({ lot }: { lot: Lot }) {
  const now = useNow();
  const s = paymentSummary(lot);
  const sold = s.paid + s.pending + s.refused + s.expired;
  const w = (v: number) => `${sold ? (v / sold) * 100 : 0}%`;
  return (
    <div className="ra-paybar">
      <div className="ra-paybar__track">
        <i className="ra-paybar__paid" style={{ width: w(s.paid) }} />
        <i className="ra-paybar__pending" style={{ width: w(s.pending) }} />
        <i className="ra-paybar__failed" style={{ width: w(s.refused + s.expired) }} />
      </div>
      <div className="ra-paybar__legend">
        <span className="ra-good">
          <I name="dot" className="ra-i--dot" /> {t('pay.barPaid', { count: s.paid })}
        </span>
        {s.pending > 0 && (
          <span className="ra-warn">
            <I name="dot" className="ra-i--dot" /> {t('pay.barPending', { count: s.pending })}
            {s.nextDeadline && ` (${countdown(Math.max(0, s.nextDeadline - now))})`}
          </span>
        )}
        {s.refused > 0 && <span className="ra-bad"><I name="dot" className="ra-i--dot" /> {t('pay.barRefused', { count: s.refused })}</span>}
        {s.expired > 0 && <span className="ra-bad"><I name="dot" className="ra-i--dot" /> {t('pay.barExpired', { count: s.expired })}</span>}
        {s.returned > 0 && <span className="ra-muted"><I name="returned" /> {t('pay.barReturned', { count: s.returned })}</span>}
        {lot.waitlist.length > 0 && <span className="ra-muted">{t('pay.barWaitlist', { count: lot.waitlist.length })}</span>}
      </div>
      {s.final && <div className="ra-small ra-muted">{t('pay.final')}</div>}
    </div>
  );
}

function OrderList({ lot }: { lot: Lot }) {
  const db = useDB();
  const now = useNow();
  const { role, buyerId } = useSession();
  const unit = product(db, lot.productId).unit;
  if (!lot.orders.length) return <p className="ra-muted">{t('lot.noOrders')}</p>;
  const ended = !isActive(lot, now);
  // After the end, the ones that still need attention go first.
  const order = (st?: string) => (st === 'pending' ? 0 : st === 'paid' ? 2 : 1);
  const list = ended ? [...lot.orders].sort((a, b) => order(a.status) - order(b.status) || b.ts - a.ts) : [...lot.orders].reverse();
  return (
    <ol className="ra-bids ra-bids--orders" tabIndex={0} aria-label={t('lot.ordersLive')}>
      {list.map((o) => {
        const me = role === 'buyer' && o.buyerId === buyerId;
        const buyer = account(db, o.buyerId);
        return (
          <li key={o.id} className={`${me ? 'is-me' : ''}${o.status === 'refused' || o.status === 'expired' ? ' is-closed' : ''}`}>
            <span className="ra-bids__who">
              {nameOf(db, buyer.id)}
              {me && <span className="ra-tag">{t('common.you')}</span>}
              {o.fromWaitlist && <span className="ra-tag ra-tag--soft">{t('lot.fromQueue')}</span>}
            </span>
            <span className="ra-mono ra-bids__price">
              {fmtNum(o.qty)} {unitName(unit)}
            </span>
            <span className="ra-bids__note">
              <span className="ra-mono ra-bids__time">{fmtTime(o.ts)}</span>
              <RatingBadge account={buyer} />
            </span>
            <span className="ra-bids__status">{ended && <InvoiceStatus order={o} now={now} />}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Buyer: leave a request (quantity only), get an invoice when the auction ends
// ---------------------------------------------------------------------------

function BuyerAction({ lot, go }: { lot: Lot; go: Go }) {
  const db = useDB();
  const now = useNow();
  const { buyerId } = useSession();
  const me = account(db, buyerId);
  const active = isActive(lot, now);
  const last = orderOf(lot, buyerId);
  const mine = last && holds(last) ? last : undefined;
  const waitPos = lot.waitlist.findIndex((w) => w.buyerId === buyerId);
  const invoicesOpen = lot.orders.some((o) => o.status === 'pending');
  const [qty, setQty] = useState('');
  const [editing, setEditing] = useState(false);

  if (mine?.status === 'pending') {
    const total = currentPrice(lot) * mine.qty;
    return (
      <div className="ra-action ra-action--alert">
        <div className="ra-action__title">
          {mine.fromWaitlist ? t('buyer.payTitleWaitlist') : t('buyer.payTitleWon')}
        </div>
        <p>
          {rich('buyer.payText', {
            qty: t('common.nPcs', { count: mine.qty }),
            price: <b className="ra-mono">{money(currentPrice(lot))}</b>,
            time: <b className="ra-mono">{countdown(Math.max(0, (mine.payBy ?? now) - now))}</b>,
          })}
        </p>
        <PayActions lot={lot} order={mine} total={total} />
        <InvoiceView lot={lot} order={mine} />
      </div>
    );
  }
  if (mine?.status === 'paid') {
    return (
      <div className="ra-action ra-action--done">
        <div className="ra-action__title">
          <I name="ok" /> {t('buyer.paidTitle')}
        </div>
        <InvoiceView lot={lot} order={mine} />
        <button className="ra-btn ra-btn--ghost" onClick={() => go({ page: 'cabinet' })}>
          <I name="invoice" /> {t('buyer.allInvoices')} <I name="next" />
        </button>
      </div>
    );
  }
  if (waitPos >= 0) {
    const w = lot.waitlist[waitPos];
    return (
      <div className="ra-action ra-action--accent">
        <div className="ra-action__title">
          <I name="queue" /> {t('buyer.inQueue', { pos: waitPos + 1 })}
        </div>
        <p className="ra-muted">{t(active ? 'buyer.queueTextLive' : 'buyer.queueTextEnded', { qty: t('common.nPcs', { count: w.qty }) })}</p>
        <button className="ra-btn ra-btn--link" onClick={() => attempt(() => leaveWaitlist(lot.id, buyerId), t('buyer.leftQueue'))}>
          <I name="leave" /> {t('buyer.leaveQueue')}
        </button>
      </div>
    );
  }
  if (isBlocked(me, now) && (active || invoicesOpen)) {
    return (
      <div className="ra-action ra-action--lost">
        <div className="ra-action__title">
          <I name="blocked" /> {t('buyer.blockedTitle', { time: fmtTime(me.blockedUntil!) })}
        </div>
        <p className="ra-muted">{t('buyer.blockedText', { left: countdown(me.blockedUntil! - now) })}</p>
      </div>
    );
  }
  const lostBefore = last && !holds(last);
  const lostNote = lostBefore && (
    <p className="ra-muted ra-small">
      {last.status === 'refused' ? t('buyer.lostRefused') : t('buyer.lostExpired')}
    </p>
  );
  const missed = db.notices.some((n) => n.kind === 'missed' && n.lotId === lot.id && n.accountId === buyerId);
  if (!active) {
    if (missed && !last) {
      return (
        <div className="ra-action">
          <div className="ra-action__title">{t('buyer.missedTitle')}</div>
          <p className="ra-muted">{t('buyer.missedText')}</p>
          <button className="ra-btn ra-btn--primary" onClick={() => go({ page: 'home' })}>
            {t('buyer.toProducts')}
          </button>
        </div>
      );
    }
    if (invoicesOpen && !lostBefore) {
      return (
        <WaitlistJoin lot={lot} title={t('buyer.endedNotPaidTitle')} queue={lot.waitlist.length}>
          {rich('buyer.endedNotPaidText', { price: <b className="ra-mono">{money(currentPrice(lot))}</b> })}
        </WaitlistJoin>
      );
    }
    return (
      <div className={`ra-action${lostBefore ? ' ra-action--lost' : ''}`}>
        <div className="ra-action__title">
          {lostBefore ? (last.status === 'refused' ? t('buyer.refusedTitle') : t('buyer.expiredTitle')) : t('lot.ended')}
        </div>
        <p className="ra-muted">{lostBefore ? t('buyer.lostText') : t('buyer.notTakenText')}</p>
        <button className="ra-btn ra-btn--primary" onClick={() => go({ page: 'home' })}>
          {t('buyer.toProducts')}
        </button>
      </div>
    );
  }
  if (mine && !editing) {
    return (
      <div className="ra-action ra-action--ok">
        <div className="ra-action__title">
          <I name="ok" /> {t('buyer.reservedTitle', { qty: t('common.nPcs', { count: mine.qty }) })}
        </div>
        <p>{rich('buyer.reservedText', { total: <b className="ra-mono">{money(currentPrice(lot) * mine.qty)}</b> })}</p>
        <div className="ra-action__row">
          <button
            className="ra-btn ra-btn--ghost"
            onClick={() => {
              setQty(String(mine.qty));
              setEditing(true);
            }}
          >
            <I name="edit" /> {t('buyer.changeQty')}
          </button>
          <button className="ra-btn ra-btn--link" onClick={() => attempt(() => cancelOrder(lot.id, buyerId), t('buyer.cancelled'))}>
            <I name="close" /> {t('buyer.cancel')}
          </button>
        </div>
      </div>
    );
  }

  const free = remaining(lot) + (mine?.qty ?? 0);
  if (free === 0) {
    return (
      <WaitlistJoin lot={lot} title={t('buyer.soldOutTitle')} queue={lot.waitlist.length}>
        {lostNote}
        {t('buyer.soldOutText')}
      </WaitlistJoin>
    );
  }

  const n = Number(qty.replace(',', '.'));
  const pace = lot.orders.filter((o) => now - o.ts < 60_000).reduce((x, o) => x + o.qty, 0);
  return (
    <form
      className="ra-action ra-action--accent"
      onSubmit={(e) => {
        e.preventDefault();
        if (attempt(() => requestOrder(lot.id, buyerId, n), mine ? t('buyer.qtyChanged') : t('buyer.reserved'))) setEditing(false);
      }}
    >
      <div className="ra-action__title">
        <I name="fire" /> {t('buyer.takeTitle')}
      </div>
      <p className="ra-muted">
        {rich('buyer.takeLeft', { qty: <b className="ra-mono">{t('common.nPcs', { count: free })}</b> })}
        {pace > 0 && ` ${t('buyer.takePace', { qty: t('common.nPcs', { count: pace }) })}`} {t('buyer.takeNote')}
      </p>
      <div className="ra-action__row">
        <label className="ra-qty">
          <input inputMode="numeric" placeholder={t('buyer.howMany')} value={qty} onChange={(e) => setQty(e.target.value)} autoFocus={editing} />
          <span>{t('common.pcs')}</span>
        </label>
        <button className="ra-btn ra-btn--primary ra-btn--lg" disabled={!(n > 0)}>
          <I name={mine ? 'ok' : 'take'} /> {mine ? t('common.save') : t('buyer.take')}
        </button>
      </div>
      <div className="ra-action__row">
        {[1, 2, 3, MAX_PER_BUYER].filter((k, i, arr) => k <= free && arr.indexOf(k) === i).map((k) => (
          <button key={k} type="button" className={`ra-chip${Number(qty) === k ? ' is-on' : ''}`} onClick={() => setQty(String(k))}>
            {t('common.nPcs', { count: k })}
          </button>
        ))}
        <span className="ra-muted ra-small">{t('buyer.perBuyer', { count: MAX_PER_BUYER })}</span>
      </div>
      {n > 0 && (
        <p className="ra-muted ra-small">
          {n > free
            ? t('buyer.notEnough', { qty: t('common.nPcs', { count: free }) })
            : t('buyer.totalNow', { total: money(n * currentPrice(lot)) })}
        </p>
      )}
    </form>
  );
}

function WaitlistJoin({ lot, title, queue, children }: { lot: Lot; title: string; queue: number; children: ReactNode }) {
  const { buyerId } = useSession();
  const [qty, setQty] = useState(1);
  return (
    <div className="ra-action ra-action--lost">
      <div className="ra-action__title">{title}</div>
      <p className="ra-muted">{children}</p>
      <div className="ra-action__row">
        {[1, 2, 3, MAX_PER_BUYER].map((k) => (
          <button key={k} type="button" className={`ra-chip${qty === k ? ' is-on' : ''}`} onClick={() => setQty(k)}>
            {t('common.nPcs', { count: k })}
          </button>
        ))}
      </div>
      <div className="ra-action__row">
        <button className="ra-btn ra-btn--primary ra-btn--lg" onClick={() => attempt(() => joinWaitlist(lot.id, buyerId, qty), t('buyer.joinedQueue'))}>
          <I name="queue" /> {t('buyer.joinQueue')}
        </button>
        <span className="ra-muted ra-small">{queue ? t('buyer.queueSize', { count: queue, pos: queue + 1 }) : t('buyer.queueEmpty')}</span>
      </div>
    </div>
  );
}

/** The winning seller's view after the auction: who paid, who didn't, and what came back. */
export function WinnerResult({ lot }: { lot: Lot }) {
  const now = useNow();
  const { supplierId } = useSession();
  const s = paymentSummary(lot);
  const price = currentPrice(lot);
  return (
    <div className={`ra-action ${s.final ? 'ra-action--ok' : 'ra-action--accent'}`}>
      <div className="ra-action__title">
        <I name="win" /> {s.final ? t('seller.wonFinal') : t('seller.wonPaying')}
      </div>
      <p>
        {rich('seller.wonPaid', {
          price: money(price),
          qty: <b>{t('common.nPcs', { count: s.paid })}</b>,
          revenue: <b className="ra-mono">{money(s.revenue)}</b>,
        })}
        {s.pending > 0 &&
          t('seller.wonPending', { qty: t('common.nPcs', { count: s.pending }), left: countdown(Math.max(0, (s.nextDeadline ?? now) - now)) })}
        .
      </p>
      {s.refused + s.expired > 0 && (
        <p className="ra-muted ra-small">{t('seller.wonUnpaid', { qty: t('common.nPcs', { count: s.refused + s.expired }) })}</p>
      )}
      {s.returned > 0 &&
        (lot.relaunched ? (
          <p className="ra-small ra-muted">{t('seller.relaunchedText', { qty: t('common.nPcs', { count: s.returned }) })}</p>
        ) : (
          <div className="ra-action__row">
            <button
              className="ra-btn ra-btn--primary"
              onClick={() => attempt(() => relaunchLeftover(lot.id, supplierId, 3 * 60_000), t('seller.relaunched'))}
            >
              <I name="returned" /> {t('seller.relaunch', { qty: t('common.nPcs', { count: s.returned }) })}
            </button>
            <span className="ra-small ra-muted">{t('seller.relaunchHint', { start: money(lot.startPrice), min: money(price) })}</span>
          </div>
        ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Supplier: lower the price
// ---------------------------------------------------------------------------

function SupplierAction({ lot }: { lot: Lot }) {
  const db = useDB();
  const now = useNow();
  const { supplierId } = useSession();
  const me = account(db, supplierId);
  const p = product(db, lot.productId);
  const active = isActive(lot, now);
  const isLeader = leaderId(lot) === supplierId;
  const part = lot.participants.find((x) => x.supplierId === supplierId);
  const price = currentPrice(lot);
  const [min, setMin] = useState(() => String(Math.max(lot.step, Math.round((price * 0.9) / lot.step) * lot.step)));
  const [editing, setEditing] = useState(false);
  // When a competitor goes below this seller's minimum, suggest a new one a little under the current price.
  const pausedNow = part?.status === 'paused' && !isLeader;
  useEffect(() => {
    if (pausedNow) setMin(String(Math.max(lot.step, Math.round((price * 0.95) / lot.step) * lot.step)));
  }, [pausedNow]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) {
    if (isLeader) return <WinnerResult lot={lot} />;
    return (
      <div className={`ra-action${part ? ' ra-action--lost' : ''}`}>
        <div className="ra-action__title">{part ? t('seller.lostTitle') : t('lot.ended')}</div>
        <p className="ra-muted">
          {t('seller.lostWinner', { who: nameOf(db, leaderId(lot)), price: money(price) })}
          {part && ` ${t('seller.lostTip')}`}
        </p>
      </div>
    );
  }

  if (!me.productIds.includes(lot.productId)) {
    return (
      <div className="ra-action">
        <div className="ra-action__title">{t('errors.notYourProduct')}</div>
        <p className="ra-muted">{t('seller.onlyOwners')}</p>
        <button className="ra-btn ra-btn--primary" onClick={() => attempt(() => toggleAssortment(supplierId, lot.productId), t('seller.addedToMine'))}>
          <I name="plus" /> {t('seller.iHaveIt')}
        </button>
      </div>
    );
  }

  const n = Number(min.replace(/\s/g, '').replace(',', '.'));
  const minForm = (title: string, button: string, success: string, icon: 'ok' | 'launch' = 'launch') => (
    <form
      className="ra-action__form"
      onSubmit={(e) => {
        e.preventDefault();
        if (attempt(() => setMinPrice(lot.id, supplierId, n), success)) setEditing(false);
      }}
    >
      <div className="ra-action__row">
        <label className="ra-qty">
          <span className="ra-qty__label">{title}</span>
          <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
          <span>₽</span>
        </label>
        <button className="ra-btn ra-btn--primary ra-btn--lg" disabled={!(n > 0)}>
          <I name={icon} /> {button}
        </button>
      </div>
      {n > 0 && n < price && (
        <p className="ra-muted ra-small">
          {t('seller.minHint', { pct: pct(1 - n / p.basePrice), regular: money(p.basePrice) })}
        </p>
      )}
    </form>
  );

  // Paused: a competitor went below this seller's minimum → offer to continue.
  if (part?.status === 'paused' && !isLeader) {
    return (
      <div className="ra-action ra-action--alert">
        <div className="ra-action__title">
          <I name="error" /> {t('seller.belowTitle', { price: money(price) })}
        </div>
        <p>{rich('seller.belowText', { min: <b className="ra-mono">{money(part.minPrice)}</b> })}</p>
        {minForm(t('seller.newMin'), t('seller.continue'), t('seller.continued'))}
        <button className="ra-btn ra-btn--link" onClick={() => attempt(() => leaveAuction(lot.id, supplierId), t('seller.left'))}>
          <I name="close" /> {t('seller.dontContinue')}
        </button>
      </div>
    );
  }

  // Not taking part yet (or left earlier).
  if (!part || part.status === 'out') {
    return (
      <div className="ra-action ra-action--accent">
        <div className="ra-action__title">{t('seller.joinTitle')}</div>
        <p className="ra-muted">{t('seller.joinText', { step: money(lot.step) })}</p>
        {minForm(t('seller.myMin'), t('seller.join'), t('seller.joined'))}
      </div>
    );
  }

  // Auto-bidding is on.
  return (
    <div className={`ra-action ${isLeader ? 'ra-action--ok' : 'ra-action--accent'}`}>
      <div className="ra-action__title">{isLeader ? t('seller.leading') : t('seller.autoOn')}</div>
      <p>
        {isLeader ? t('seller.leadingText', { price: money(price) }) : t('seller.autoText', { price: money(price), step: money(lot.step) })}{' '}
        {rich('seller.yourMin', { min: <b className="ra-mono">{money(part.minPrice)}</b> })}
      </p>
      {editing ? (
        minForm(t('seller.newMin'), t('common.save'), t('seller.minChanged'), 'ok')
      ) : (
        <div className="ra-action__row">
          <button className="ra-btn ra-btn--ghost" onClick={() => setEditing(true)}>
            <I name="edit" /> {t('seller.changeMin')}
          </button>
          {!isLeader && (
            <button className="ra-btn ra-btn--link" onClick={() => attempt(() => leaveAuction(lot.id, supplierId), t('seller.left'))}>
              <I name="leave" /> {t('seller.leave')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
