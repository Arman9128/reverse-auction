import { payOrder, refuseOrder } from '../store';
import type { Account, Lot, Order } from '../types';
import { countdown, fmtTime, money, reliabilityLabel } from '../utils';
import { I } from './Icon';
import { attempt } from './ui';
import { t } from '../i18n';

/** Small pill with the invoice state; a pending one shows the time left to pay. */
export function InvoiceStatus({ order, now }: { order: Order; now: number }) {
  switch (order.status) {
    case 'paid':
      return (
        <span className="ra-pill ra-pill--good">
          <I name="ok" /> {t('inv.statusPaid')}
        </span>
      );
    case 'refused':
      return (
        <span className="ra-pill ra-pill--bad">
          <I name="close" /> {t('inv.statusRefused')}
        </span>
      );
    case 'expired':
      return (
        <span className="ra-pill ra-pill--bad">
          <I name="clockO" /> {t('inv.statusExpired')}
        </span>
      );
    case 'pending':
      return (
        <span className="ra-pill ra-pill--warn">
          <I name="wait" /> {t('inv.statusPending')} · <span className="ra-mono">{countdown(Math.max(0, (order.payBy ?? now) - now))}</span>
        </span>
      );
    default:
      return <span className="ra-pill">{t('inv.statusReserved')}</span>;
  }
}

/** "Pay" and "Refuse" for a pending invoice. */
export function PayActions({ lot, order, total }: { lot: Lot; order: Order; total: number }) {
  return (
    <div className="ra-action__row ra-payrow">
      <button
        className="ra-btn ra-btn--primary"
        onClick={(e) => {
          e.stopPropagation();
          attempt(() => payOrder(lot.id, order.buyerId), t('inv.paidToast'));
        }}
      >
        <I name="pay" /> {t('inv.pay', { total: money(total) })}
      </button>
      <button
        className="ra-btn ra-btn--link ra-btn--danger"
        onClick={(e) => {
          e.stopPropagation();
          if (window.confirm(t('inv.refuseConfirm')))
            attempt(() => refuseOrder(lot.id, order.buyerId), t('buyer.lostRefused'));
        }}
      >
        <I name="close" /> {t('inv.refuse')}
      </button>
    </div>
  );
}

export function RatingBadge({ account }: { account: Account }) {
  const r = reliabilityLabel(account);
  return (
    <span className={`ra-rating ra-rating--${r.tone}`}>
      <I name="rating" /> {r.text}
    </span>
  );
}

/** Human description of how an order ended, for lists. */
export function closedText(order: Order): string {
  if (order.status === 'paid') return t('inv.paidAt', { time: fmtTime(order.closedAt ?? order.ts) });
  if (order.status === 'refused') return t('inv.refusedAt', { time: fmtTime(order.closedAt ?? order.ts) });
  if (order.status === 'expired') return t('inv.expiredText');
  return '';
}
