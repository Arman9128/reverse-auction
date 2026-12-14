import { useState } from 'react';
import type { Go } from '../nav';
import { BLOCK_MS, STRIKES_TO_BLOCK } from '../payments';
import { leaveWaitlist, useDB, useNow, useSession } from '../store';
import type { Lot, Order } from '../types';
import { account, countdown, currentPrice, fmtDate, fmtNum, fmtTime, invoiceFor, isActive, isBlocked, leaderId, money, orderOf, product, reliability } from '../utils';
import { t } from '../i18n';
import { accountName, cityName, nameOf, productName, unitName } from '../i18n/names';
import { I } from './Icon';
import { InvoiceView } from './Invoice';
import { closedText, InvoiceStatus, PayActions, RatingBadge } from './Payment';
import { ProductImage } from './ProductImage';
import { attempt, Empty } from './ui';

export function BuyerCabinet({ go }: { go: Go }) {
  const db = useDB();
  const now = useNow();
  const { buyerId } = useSession();
  const me = account(db, buyerId);
  const [openInvoice, setOpenInvoice] = useState<string | null>(null);

  // One buyer can have several orders on a lot (e.g. refused one, then got units from the waiting list).
  const mine = db.lots.flatMap((lot) => lot.orders.filter((o) => o.buyerId === buyerId).map((order) => ({ lot, order })));
  const reserved = mine.filter((x) => isActive(x.lot, now) && orderOf(x.lot, buyerId) === x.order).sort((a, b) => a.lot.endAt - b.lot.endAt);
  const rank = (o: Order) => (o.status === 'pending' ? 0 : 1);
  const invoices = mine
    .filter((x) => x.order.status)
    .map((x) => invoiceFor(x.lot, x.order, product(db, x.lot.productId).basePrice))
    .sort((a, b) => rank(a.order) - rank(b.order) || b.issuedAt - a.issuedAt);
  const pending = invoices.filter((i) => i.order.status === 'pending');
  const paid = invoices.filter((i) => i.order.status === 'paid');
  const waitlists = db.lots
    .map((lot) => ({ lot, pos: lot.waitlist.findIndex((w) => w.buyerId === buyerId) }))
    .filter((x) => x.pos >= 0);

  const r = reliability(me);
  const blocked = isBlocked(me, now);

  return (
    <div className="ra-page ra-cabinet">
      <header className="ra-cabinet__head">
        <div>
          <div className="ra-eyebrow">{t('cab.buyerTitle')}</div>
          <h1>{accountName(me)}</h1>
          <div className="ra-muted">
            {t('cab.buyerRole')} · {cityName(me.city)} · <RatingBadge account={me} />
          </div>
        </div>
        <div className="ra-kpis">
          <div className="ra-kpi">
            <b className={pending.length ? 'ra-warn' : ''}>{pending.length}</b>
            <span>{pending.length ? t('cab.kpiPending', { count: pending.length }) : t('cab.kpiNoPending')}</span>
          </div>
          <div className="ra-kpi">
            <b>{money(paid.reduce((s, i) => s + i.total, 0))}</b>
            <span>{t('cab.kpiPaid')}</span>
          </div>
          <div className="ra-kpi">
            <b className="ra-good">{money(paid.reduce((s, i) => s + i.saved, 0))}</b>
            <span>{t('cab.kpiSaved')}</span>
          </div>
          <div className="ra-kpi">
            <b className={r === null ? '' : r >= 0.9 ? 'ra-good' : r >= 0.7 ? 'ra-warn' : 'ra-bad'}>{r === null ? '—' : `${Math.round(r * 100)}%`}</b>
            <span>{t('cab.kpiReliability')}</span>
          </div>
        </div>
      </header>

      {blocked ? (
        <div className="ra-banner ra-banner--bad">
          <I name="blocked" /> <b>{t('buyer.blockedTitle', { time: fmtTime(me.blockedUntil!) })}</b> ({countdown(me.blockedUntil! - now)}).{' '}
          {t('cab.blockedText')}
        </div>
      ) : (
        <div className="ra-banner">
          <I name="rating" /> <b>{t('cab.ratingTitle')}</b>{' '}
          {t('cab.ratingText', { paid: me.paid ?? 0, failed: me.failed ?? 0, strikes: STRIKES_TO_BLOCK, minutes: BLOCK_MS / 60_000 })}
          {(me.strikes ?? 0) > 0 && <b className="ra-warn"> {t('cab.ratingWarn')}</b>}
        </div>
      )}

      {pending.length > 0 && (
        <section className="ra-box ra-box--alert">
          <h2 className="ra-h3">
            <I name="pay" /> {t('cab.payTitle')}
          </h2>
          <p className="ra-muted ra-small">{t('cab.payText')}</p>
          <ul className="ra-results">
            {pending.map((inv) => {
              const p = product(db, inv.lot.productId);
              return (
                <li key={inv.number}>
                  <div className="ra-results__line ra-results__line--pay">
                    <ProductImage product={p} small />
                    <div className="ra-results__main">
                      <div className="ra-strong">{productName(p)}</div>
                      <div className="ra-muted ra-small">
                        {fmtNum(inv.order.qty)} {unitName(p.unit)} × {money(inv.unitPrice)} · {nameOf(db, inv.supplierId)}
                        {inv.order.fromWaitlist && ` · ${t('cab.fromWaitlist')}`}
                      </div>
                    </div>
                    <div className="ra-r">
                      <InvoiceStatus order={inv.order} now={now} />
                    </div>
                    <PayActions lot={inv.lot} order={inv.order} total={inv.total} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="ra-box">
        <h2 className="ra-h3">
          <I name="wait" /> {t('cab.reservedTitle')}
        </h2>
        {reserved.length ? (
          <ul className="ra-results">
            {reserved.map(({ lot, order }) => (
              <ReservedRow key={order.id} lot={lot} order={order} now={now} go={go} />
            ))}
          </ul>
        ) : (
          <Empty title={t('cab.reservedEmpty')}>
            {t('cab.reservedEmptyText')}{' '}
            <button className="ra-btn ra-btn--link" onClick={() => go({ page: 'home' })}>
              {t('buyer.toProducts')} <I name="next" />
            </button>
          </Empty>
        )}
      </section>

      {waitlists.length > 0 && (
        <section className="ra-box">
          <h2 className="ra-h3">
            <I name="queue" /> {t('cab.waitlistTitle')}
          </h2>
          <p className="ra-muted ra-small">{t('cab.waitlistText')}</p>
          <ul className="ra-results">
            {waitlists.map(({ lot, pos }) => {
              const p = product(db, lot.productId);
              const w = lot.waitlist[pos];
              return (
                <li key={lot.id}>
                  <div className="ra-results__line" onClick={() => go({ page: 'lot', lotId: lot.id })}>
                    <ProductImage product={p} small />
                    <div className="ra-results__main">
                      <div className="ra-strong">{productName(p)}</div>
                      <div className="ra-muted ra-small">
                        {fmtNum(w.qty)} {unitName(p.unit)} · {t('cab.atFinalPrice')}
                      </div>
                    </div>
                    <div className="ra-r">
                      <span className="ra-pill ra-pill--accent">{t('cab.queuePos', { pos: pos + 1 })}</span>
                      <button
                        className="ra-btn ra-btn--link ra-small"
                        onClick={(e) => {
                          e.stopPropagation();
                          attempt(() => leaveWaitlist(lot.id, buyerId), t('buyer.leftQueue'));
                        }}
                      >
                        {t('cab.leave')}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="ra-box">
        <h2 className="ra-h3">
          <I name="invoice" /> {t('cab.invoicesTitle')}
        </h2>
        {invoices.length ? (
          <ul className="ra-results">
            {invoices.map((inv) => {
              const p = product(db, inv.lot.productId);
              const isOpen = openInvoice === inv.number;
              const closed = inv.order.status === 'refused' || inv.order.status === 'expired';
              return (
                <li key={inv.number} className={`ra-results__invoice${isOpen ? ' is-open' : ''}${closed ? ' is-closed' : ''}`}>
                  <div className="ra-results__line" onClick={() => setOpenInvoice(isOpen ? null : inv.number)}>
                    <ProductImage product={p} small />
                    <div className="ra-results__main">
                      <div className="ra-strong">
                        {t('cab.invoiceNo', { number: inv.number })} · {productName(p)}
                      </div>
                      <div className="ra-muted ra-small">
                        {fmtDate(inv.issuedAt)} · {nameOf(db, inv.supplierId)} · {fmtNum(inv.order.qty)} {unitName(p.unit)} × {money(inv.unitPrice)}
                        {inv.order.status !== 'pending' && ` · ${closedText(inv.order)}`}
                      </div>
                    </div>
                    <div className="ra-r">
                      <div className="ra-strong ra-mono">{money(inv.total)}</div>
                      <InvoiceStatus order={inv.order} now={now} />
                    </div>
                    <span className="ra-results__chev">
                      <I name={isOpen ? 'up' : 'down'} />
                    </span>
                  </div>
                  {isOpen && <InvoiceView lot={inv.lot} order={inv.order} />}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title={t('cab.invoicesEmpty')}>{t('cab.invoicesEmptyText')}</Empty>
        )}
      </section>
    </div>
  );
}

function ReservedRow({ lot, order, now, go }: { lot: Lot; order: Order; now: number; go: Go }) {
  const db = useDB();
  const p = product(db, lot.productId);
  return (
    <li>
      <div className="ra-results__line" onClick={() => go({ page: 'lot', lotId: lot.id })}>
        <ProductImage product={p} small />
        <div className="ra-results__main">
          <div className="ra-strong">{productName(p)}</div>
          <div className="ra-muted ra-small">
            {t('cab.reservedRow', { qty: fmtNum(order.qty), unit: unitName(p.unit), price: money(currentPrice(lot)), who: nameOf(db, leaderId(lot)) })}
          </div>
        </div>
        <div className="ra-r">
          <span className="ra-pill ra-pill--live">
            <span className="ra-dot" /> {countdown(lot.endAt - now)}
          </span>
          <div className="ra-small ra-muted ra-mono">≈ {money(currentPrice(lot) * order.qty)}</div>
        </div>
      </div>
    </li>
  );
}
