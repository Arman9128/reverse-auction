import { useDB } from '../store';
import { account, fmtDate, fmtNum, fmtTime, invoiceFor, money, pct, product } from '../utils';
import type { Lot, Order } from '../types';
import { RatingBadge } from './Payment';
import { t } from '../i18n';
import { accountName, cityName, productName, unitName } from '../i18n/names';

export function InvoiceView({ lot, order }: { lot: Lot; order: Order }) {
  const db = useDB();
  const p = product(db, lot.productId);
  const inv = invoiceFor(lot, order, p.basePrice);
  const supplier = account(db, inv.supplierId);
  const buyer = account(db, order.buyerId);
  const saveRate = (p.basePrice - inv.unitPrice) / p.basePrice;

  return (
    <div className="ra-invoice">
      <div className="ra-invoice__head">
        <div>
          <div className="ra-eyebrow">{t('inv.title')}</div>
          <div className="ra-invoice__no">№ {inv.number}</div>
          <div className="ra-muted">{t('inv.meta', { date: fmtDate(inv.issuedAt), number: String(lot.number) })}</div>
        </div>
        <div className={`ra-invoice__seal ra-invoice__seal--${order.status ?? 'pending'}`}>
          {order.status === 'paid'
            ? t('inv.sealPaid', { time: fmtTime(order.closedAt ?? order.ts) })
            : order.status === 'refused'
              ? t('inv.sealRefused')
              : order.status === 'expired'
                ? t('inv.sealExpired')
                : t('inv.sealPending', { time: fmtTime(order.payBy ?? lot.endAt) })}
        </div>
      </div>

      <div className="ra-invoice__parties">
        <div>
          <div className="ra-label">{t('inv.seller')}</div>
          <div className="ra-strong">{accountName(supplier)}</div>
          <div className="ra-muted">{cityName(supplier.city)}</div>
        </div>
        <div>
          <div className="ra-label">{t('inv.buyer')}</div>
          <div className="ra-strong">{accountName(buyer)}</div>
          <div className="ra-muted">{cityName(buyer.city)}</div>
          <RatingBadge account={buyer} />
        </div>
      </div>

      <table className="ra-table ra-invoice__table">
        <thead>
          <tr>
            <th>{t('inv.colName')}</th>
            <th className="ra-r">{t('inv.colQty')}</th>
            <th className="ra-r">{t('inv.colPrice')}</th>
            <th className="ra-r">{t('inv.colSum')}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{productName(p)}</td>
            <td className="ra-r ra-mono" data-label={t('inv.colQty')}>
              {fmtNum(order.qty)} {unitName(p.unit)}
            </td>
            <td className="ra-r ra-mono" data-label={t('inv.colPrice')}>{money(inv.unitPrice)}</td>
            <td className="ra-r ra-mono" data-label={t('inv.colSum')}>{money(inv.total)}</td>
          </tr>
        </tbody>
      </table>

      <div className="ra-invoice__totals">
        <div>
          <span>{t('inv.regularPer', { unit: unitName(p.unit) })}</span>
          <span className="ra-mono">{money(p.basePrice)}</span>
        </div>
        <div className="ra-good">
          <span>{t('inv.saved', { pct: pct(saveRate) })}</span>
          <span className="ra-mono">{money(inv.saved)}</span>
        </div>
        <div>
          <span>{t('inv.vat')}</span>
          <span className="ra-mono">{money(inv.vat)}</span>
        </div>
        <div className="ra-invoice__grand">
          <span>{order.status === 'paid' ? t('inv.statusPaid') : t('inv.total')}</span>
          <span className="ra-mono">{money(inv.total)}</span>
        </div>
      </div>
      <p className="ra-fineprint">{t('inv.fineprint')}</p>
    </div>
  );
}
