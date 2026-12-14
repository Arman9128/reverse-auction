import { useState } from 'react';
import type { Go } from '../nav';
import { startPriceFor, suggestedMin, volumeFor } from '../seed';
import { addProduct, createLot, relaunchLeftover, useDB, useNow, useSession } from '../store';
import type { Lot, Product } from '../types';
import { account, countdown, currentPrice, fmtNum, isActive, latestLot, leaderId, money, paymentSummary, totalQty } from '../utils';
import { categoryIcons, defaultCategoryIcon, FontAwesomeIcon, I } from './Icon';
import { Select } from './Select';
import { ProductImage } from './ProductImage';
import { attempt, Empty } from './ui';
import { t } from '../i18n';
import { accountName, categoryName, cityName, nameOf, personName, productName, unitName } from '../i18n/names';
import { rich } from '../i18n/rich';

const AUCTION_MINUTES = 3;

export function SupplierCabinet({ go }: { go: Go }) {
  const db = useDB();
  const now = useNow();
  const { supplierId } = useSession();
  const me = account(db, supplierId);
  const products = me.productIds.map((id) => db.products.find((p) => p.id === id)).filter((p): p is Product => !!p);

  const myLots = db.lots.filter((l) => l.bids.some((b) => b.supplierId === supplierId));
  const running = myLots.filter((l) => isActive(l, now));
  const finished = myLots.filter((l) => !isActive(l, now)).sort((a, b) => b.endAt - a.endAt);
  const won = finished.filter((l) => leaderId(l) === supplierId);
  const sums = won.map(paymentSummary);
  const revenue = sums.reduce((s, x) => s + x.revenue, 0);
  const awaiting = won.reduce((s, l, i) => s + sums[i].pending * currentPrice(l), 0);

  return (
    <div className="ra-page ra-cabinet">
      <header className="ra-cabinet__head">
        <div>
          <div className="ra-eyebrow">{t('scab.title')}</div>
          <h1>{accountName(me)}</h1>
          <div className="ra-muted">
            {personName(me)} · {cityName(me.city)}
          </div>
        </div>
        <div className="ra-kpis">
          <div className="ra-kpi">
            <b>{running.length}</b>
            <span>{t('scab.kpiRunning')}</span>
          </div>
          <div className="ra-kpi">
            <b>{won.length}</b>
            <span>{t('scab.kpiWins', { count: won.length })}</span>
          </div>
          <div className="ra-kpi">
            <b className="ra-good">{money(revenue)}</b>
            <span>{t('scab.kpiRevenue')}</span>
          </div>
          <div className="ra-kpi">
            <b className={awaiting ? 'ra-warn' : ''}>{money(awaiting)}</b>
            <span>{t('scab.kpiAwaiting')}</span>
          </div>
        </div>
      </header>

      <section>
        <div className="ra-section-head">
          <h2 className="ra-section-title">{t('scab.myProducts')}</h2>
          <p className="ra-muted">{t('scab.myProductsText')}</p>
        </div>
        <div className="ra-mygrid">
          {products.map((p) => (
            <MyProduct key={p.id} p={p} go={go} />
          ))}
          <AddProduct />
        </div>
      </section>

      <section className="ra-box">
        <h2 className="ra-h3">
          <I name="win" /> {t('scab.results')}
        </h2>
        {finished.length ? (
          <ul className="ra-results">
            {finished.map((l) => {
              const p = db.products.find((x) => x.id === l.productId)!;
              const win = leaderId(l) === supplierId;
              return (
                <li key={l.id}>
                  <div className="ra-results__line" onClick={() => go({ page: 'lot', lotId: l.id })}>
                    <ProductImage product={p} small />
                    <div className="ra-results__main">
                      <div className="ra-strong">{productName(p)}</div>
                      <div className="ra-muted ra-small">
                        {t('scab.resultLine', { number: String(l.number), price: money(currentPrice(l)), unit: unitName(p.unit) })}
                      </div>
                    </div>
                    {win ? (
                      <WinRow lot={l} now={now} supplierId={supplierId} />
                    ) : (
                      <span className="ra-pill">{t('scab.wonBy', { who: nameOf(db, leaderId(l)) })}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title={t('scab.resultsEmpty')}>{t('scab.resultsEmptyText', { minutes: AUCTION_MINUTES })}</Empty>
        )}
      </section>
    </div>
  );
}

function MyProduct({ p, go }: { p: Product; go: Go }) {
  const db = useDB();
  const now = useNow();
  const { supplierId } = useSession();
  const lot = latestLot(db, p.id, now);
  const live = lot && isActive(lot, now) ? lot : undefined;
  const [price, setPrice] = useState(() => String(startPriceFor(p)));
  const [min, setMin] = useState(() => String(suggestedMin(startPriceFor(p))));
  const [volume, setVolume] = useState(() => String(volumeFor(p.unit)));
  const part = live?.participants.find((x) => x.supplierId === supplierId);

  return (
    <article className="ra-myproduct">
      <div className="ra-myproduct__head">
        <ProductImage product={p} small />
        <div>
          <div className="ra-muted ra-small">{categoryName(p.category)}</div>
          <h3>{productName(p)}</h3>
        </div>
      </div>

        {live ? (
          <>
            <div className="ra-myproduct__status">
              <span className="ra-pill ra-pill--live">
                <span className="ra-dot" /> {countdown(live.endAt - now)}
              </span>
              {leaderId(live) === supplierId ? (
                <span className="ra-pill ra-pill--good">{t('seller.leading')}</span>
              ) : part?.status === 'paused' ? (
                <span className="ra-pill ra-pill--hot">{t('scab.belowMin')}</span>
              ) : part?.status === 'auto' ? (
                <span className="ra-pill ra-pill--warn">{t('scab.auto')}</span>
              ) : (
                <span className="ra-pill">{t('scab.notIn')}</span>
              )}
            </div>
            <div className="ra-small ra-muted">
              {rich('scab.priceNow', { price: <b className="ra-mono">{money(currentPrice(live))}</b> })}
              {part && part.status !== 'out' && <> · {rich('scab.yourMin', { min: <b className="ra-mono">{money(part.minPrice)}</b> })}</>}
              <br />
              {t('scab.taken', { taken: fmtNum(totalQty(live)), total: fmtNum(live.volume) })}
            </div>
            <button
              className={`ra-btn ra-btn--block ${part?.status === 'paused' && leaderId(live) !== supplierId ? 'ra-btn--hot' : 'ra-btn--primary'}`}
              onClick={() => go({ page: 'lot', lotId: live.id })}
            >
              {part?.status === 'paused' && leaderId(live) !== supplierId ? t('seller.continue') : t('home.toAuction')}
            </button>
          </>
        ) : (
          <form
            className="ra-myproduct__form"
            onSubmit={(e) => {
              e.preventDefault();
              const num = (x: string) => Number(x.replace(/\s/g, '').replace(',', '.'));
              attempt(() => {
                const lotId = createLot(supplierId, p.id, num(price), num(min), AUCTION_MINUTES * 60_000, num(volume));
                go({ page: 'lot', lotId });
              }, t('scab.launched', { minutes: AUCTION_MINUTES }));
            }}
          >
            <div className="ra-muted ra-small">
              {rich('scab.regular', { price: <s>{money(p.basePrice)}</s> })}
            </div>
            <label className="ra-qty">
              <span className="ra-qty__label">{t('scab.start')}</span>
              <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={t('scab.startAria')} />
              <span>₽</span>
            </label>
            <label className="ra-qty">
              <span className="ra-qty__label">{t('scab.min')}</span>
              <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} aria-label={t('scab.minAria')} />
              <span>₽</span>
            </label>
            <label className="ra-qty">
              <span className="ra-qty__label">{t('scab.qty')}</span>
              <input inputMode="numeric" value={volume} onChange={(e) => setVolume(e.target.value)} aria-label={t('scab.qtyAria')} />
              <span>{t('common.pcs')}</span>
            </label>
            <button className="ra-btn ra-btn--primary ra-btn--block" disabled={!price || !min || !volume}>
              <I name="launch" /> {t('scab.launch')}
            </button>
          </form>
        )}
    </article>
  );
}

function AddProduct() {
  const db = useDB();
  const { supplierId } = useSession();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const unit = 'шт.';
  const [price, setPrice] = useState('');
  const categories = [...new Set(db.products.map((p) => p.category))];

  if (!open) {
    return (
      <button className="ra-myproduct ra-myproduct--add" onClick={() => setOpen(true)}>
        <span className="ra-plus">
          <I name="plus" />
        </span>
        {t('scab.addOwn')}
      </button>
    );
  }

  return (
    <form
      className="ra-myproduct ra-myproduct--form"
      onSubmit={(e) => {
        e.preventDefault();
        const basePrice = Number(price.replace(/\s/g, '').replace(',', '.'));
        const ok = attempt(() => {
          if (!(basePrice > 0)) throw new Error(t('scab.regularRequired'));
          addProduct(supplierId, { name, category: category || 'Прочее', unit, basePrice });
        }, t('scab.added'));
        if (ok) {
          setOpen(false);
          setName('');
          setPrice('');
        }
      }}
    >
      <h3>{t('scab.newProduct')}</h3>
      <label className="ra-field">
        <span>{t('scab.name')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('scab.namePlaceholder')} autoFocus />
      </label>
      <div className="ra-field-row">
        <div className="ra-field">
          <span>{t('scab.category')}</span>
          <Select
            label={t('scab.category')}
            value={category}
            onChange={setCategory}
            options={[
              ...categories.filter((c) => c !== 'Прочее').map((c) => ({ value: c, label: categoryName(c), icon: <FontAwesomeIcon icon={categoryIcons[c] ?? defaultCategoryIcon} className="ra-i" /> })),
              { value: '', label: categoryName('Прочее'), icon: <FontAwesomeIcon icon={defaultCategoryIcon} className="ra-i" /> },
            ]}
          />
        </div>
      </div>
      <label className="ra-field">
        <span>{t('scab.regularLabel')}</span>
        <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="10000" />
      </label>
      <div className="ra-action__row">
        <button className="ra-btn ra-btn--primary" disabled={name.trim().length < 3 || !price}>
          {t('scab.add')}
        </button>
        <button type="button" className="ra-btn ra-btn--link" onClick={() => setOpen(false)}>
          {t('scab.cancel')}
        </button>
      </div>
    </form>
  );
}

/** Payment status of a won auction, in one line: paid / waiting / refused / returned (+ relaunch). */
function WinRow({ lot, now, supplierId }: { lot: Lot; now: number; supplierId: string }) {
  const s = paymentSummary(lot);
  return (
    <div className="ra-r ra-winrow">
      {s.final ? <span className="ra-pill ra-pill--good">{t('scab.winClosed')}</span> : (
        <span className="ra-pill ra-pill--warn">
          {t('scab.waitingPay', { count: s.pending })} · <span className="ra-mono">{countdown(Math.max(0, (s.nextDeadline ?? now) - now))}</span>
        </span>
      )}
      <div className="ra-small">
        <span className="ra-good">
          {t('pay.barPaid', { count: s.paid })} · {money(s.revenue)}
        </span>
        {s.refused + s.expired > 0 && <span className="ra-bad"> · {t('pay.barExpired', { count: s.refused + s.expired })}</span>}
      </div>
      {s.returned > 0 && !lot.relaunched && (
        <button
          className="ra-btn ra-btn--ghost ra-btn--small"
          onClick={(e) => {
            e.stopPropagation();
            attempt(() => relaunchLeftover(lot.id, supplierId, AUCTION_MINUTES * 60_000), t('seller.relaunched'));
          }}
        >
          <I name="returned" /> {t('scab.returnedRelaunch', { count: s.returned })}
        </button>
      )}
      {s.returned > 0 && lot.relaunched && <div className="ra-small ra-muted">
          <I name="returned" /> {t('scab.returnedDone', { count: s.returned })}
        </div>}
    </div>
  );
}
