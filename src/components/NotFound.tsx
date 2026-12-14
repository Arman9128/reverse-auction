import { t } from '../i18n';
import { productName } from '../i18n/names';
import type { Go, View } from '../nav';
import { useDB, useNow } from '../store';
import { countdown, currentPrice, discount, isActive, money, pct, product } from '../utils';
import { I } from './Icon';
import { ProductImage } from './ProductImage';

/**
 * "Page not found": an unknown address (#something, a missing lot or job, or a server 404 in the WordPress theme).
 * Instead of a dead end it offers the way back and three auctions that are running right now.
 */
export function NotFound({ go, title, text, back }: { go: Go; title?: string; text?: string; back?: { label: string; view: View } }) {
  const db = useDB();
  const now = useNow();
  const live = db.lots
    .filter((l) => isActive(l, now) && l.endAt - now > 15_000)
    .map((lot) => ({ lot, p: product(db, lot.productId) }))
    .sort((a, b) => discount(b.lot, b.p.basePrice) - discount(a.lot, a.p.basePrice))
    .slice(0, 3);

  return (
    <div className="ra-page ra-404">
      <section className="ra-404__hero">
        <div className="ra-404__code" aria-hidden="true">
          4<span className="ra-404__zero"><I name="products" /></span>4
        </div>
        <h1 className="ra-404__title">{title ?? t('nf.title')}</h1>
        <p className="ra-404__text">{text ?? t('nf.text')}</p>
        <div className="ra-404__actions">
          <button className="ra-btn ra-btn--primary ra-btn--lg" onClick={() => go({ page: 'home' })}>
            <I name="products" /> {t('nf.home')}
          </button>
          {back ? (
            <button className="ra-btn ra-btn--ghost ra-btn--lg" onClick={() => go(back.view)}>
              <I name="back" /> {back.label}
            </button>
          ) : (
            <button className="ra-btn ra-btn--ghost ra-btn--lg" onClick={() => go({ page: 'cabinet' })}>
              <I name="user" /> {t('nf.cabinet')}
            </button>
          )}
        </div>
      </section>

      {live.length > 0 && (
        <section className="ra-404__live">
          <h2 className="ra-404__subtitle">
            <span className="ra-dot" /> {t('nf.liveTitle')}
          </h2>
          <div className="ra-404__lots">
            {live.map(({ lot, p }) => {
              return (
                <button key={lot.id} className="ra-404__lot" onClick={() => go({ page: 'lot', lotId: lot.id })}>
                  <ProductImage product={p} small />
                  <span className="ra-404__lotbody">
                    <span className="ra-404__lotname">{productName(p)}</span>
                    <span className="ra-404__lotprice">
                      {money(currentPrice(lot))} <em>−{pct(discount(lot, p.basePrice))}</em>
                    </span>
                    <span className="ra-404__lottime">
                      <I name="clock" /> {countdown(lot.endAt - now)}
                    </span>
                  </span>
                  <I name="next" className="ra-404__go" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <nav className="ra-404__links">
        <button className="ra-btn ra-btn--link" onClick={() => go({ page: 'jobs' })}>
          <I name="jobs" /> {t('jobs.title')}
        </button>
        <button className="ra-btn ra-btn--link" onClick={() => go({ page: 'investors' })}>
          <I name="chart" /> {t('inv2.eyebrow')}
        </button>
      </nav>
    </div>
  );
}
