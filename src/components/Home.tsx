import { useEffect, useRef, useState, type TouchEvent } from 'react';
import type { Go } from '../nav';
import { useDB, useNow, useSession } from '../store';
import type { Lot, Product } from '../types';
import { countdown, currentPrice, discount, fmtNum, fmtTime, isActive, latestLot, leaderId, money, pct, product, remaining, savings, supplierCount } from '../utils';
import { t, type Key } from '../i18n';
import { categoryName, message, nameOf, productName } from '../i18n/names';
import { rich } from '../i18n/rich';
import { I, type IconName } from './Icon';
import { ProductImage } from './ProductImage';
import { Empty } from './ui';

export function Home({ go }: { go: Go }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const howRef = useRef<HTMLDivElement>(null);
  const scrollTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="ra-home">
      <SaleBanner />
      <Slider go={go} onShowProducts={() => scrollTo(gridRef.current)} onShowHow={() => scrollTo(howRef.current)} />
      <LivePanel go={go} />
      <div ref={howRef}>
        <HowItWorks />
      </div>
      <div ref={gridRef}>
        <Showcase go={go} />
      </div>
    </div>
  );
}

function SaleBanner() {
  const db = useDB();
  const now = useNow();
  const left = Math.max(0, db.saleEndsAt - now);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const sec = Math.floor((left % 60_000) / 1000);
  const two = (x: number) => String(x).padStart(2, '0');
  return (
    <div className="ra-salebar">
      <span className="ra-bf">
        <I name="sale" /> Black Friday
      </span>
      <span>{t('home.saleBar')}</span>
      <b className="ra-mono">
        {t('common.days', { d })} {two(h)}:{two(m)}:{two(sec)}
      </b>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slider: an intro slide + the hottest running auctions.
// ---------------------------------------------------------------------------

function Slider({ go, onShowProducts, onShowHow }: { go: Go; onShowProducts: () => void; onShowHow: () => void }) {
  const db = useDB();
  const now = useNow();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // Pick the featured lots once per minute-ish, so slides don't jump while the user is looking.
  const [featured, setFeatured] = useState<string[]>([]);
  const live = db.lots.filter((l) => isActive(l, now) && l.endAt - now > 20_000);
  const liveIds = live.map((l) => l.id).join();
  useEffect(() => {
    setFeatured((prev) => {
      const stillLive = prev.filter((id) => live.some((l) => l.id === id));
      if (stillLive.length >= 3) return stillLive;
      const extra = [...live]
        .sort((a, b) => savings(b) - savings(a))
        .map((l) => l.id)
        .filter((id) => !stillLive.includes(id));
      return [...stillLive, ...extra].slice(0, 3);
    });
  }, [liveIds]);

  const lots = featured.map((id) => db.lots.find((l) => l.id === id)).filter((l): l is Lot => !!l);
  const count = lots.length + 1;
  const i = index % count;

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setIndex((v) => (v + 1) % count), 6000);
    return () => clearTimeout(t);
  }, [index, paused, count]);

  // Touch swipe: the track follows the finger, a flick of 40px+ changes the slide.
  const touch = useRef<{ x: number; y: number; dx: number; horizontal: boolean | null } | null>(null);
  const [drag, setDrag] = useState(0);
  const onTouchStart = (e: TouchEvent) => {
    const p = e.touches[0];
    touch.current = { x: p.clientX, y: p.clientY, dx: 0, horizontal: null };
    setPaused(true);
  };
  const onTouchMove = (e: TouchEvent) => {
    const s = touch.current;
    if (!s) return;
    const p = e.touches[0];
    const dx = p.clientX - s.x;
    const dy = p.clientY - s.y;
    if (s.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) s.horizontal = Math.abs(dx) > Math.abs(dy);
    if (s.horizontal) {
      s.dx = dx;
      setDrag(dx);
    }
  };
  const onTouchEnd = () => {
    const s = touch.current;
    touch.current = null;
    setDrag(0);
    setPaused(false);
    if (!s?.horizontal || count < 2) return;
    if (s.dx < -40) setIndex((i + 1) % count);
    else if (s.dx > 40) setIndex((i - 1 + count) % count);
  };

  return (
    <section
      className="ra-slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div
        className={`ra-slider__track${drag ? ' is-dragging' : ''}`}
        style={{ transform: `translateX(calc(-${i * 100}% + ${drag}px))` }}
      >
        <div className="ra-slide ra-slide--intro">
          <div className="ra-slide__text">
            <div className="ra-eyebrow">
              <span className="ra-bf">
                <I name="sale" /> Black Friday
              </span>{' '}
              {t('home.introEyebrow')}
            </div>
            <h1>{rich('home.introTitle', { em: <em>{t('home.introTitleEm')}</em> })}</h1>
            <p>{t('home.introText')}</p>
            <div className="ra-slide__actions">
              <button className="ra-btn ra-btn--primary ra-btn--lg" onClick={onShowProducts}>
                <I name="products" /> {t('home.seeProducts')}
              </button>
              <button className="ra-btn ra-btn--ghost ra-btn--lg" onClick={onShowHow}>
                <I name="info" /> {t('home.howTitle')}
              </button>
            </div>
          </div>
          <div className="ra-slide__visual ra-slide__visual--intro" aria-hidden>
            <div className="ra-fall">
              {[100, 92, 86, 81, 77].map((v, k) => (
                <div key={v} className="ra-fall__bar" style={{ height: `${v}%`, animationDelay: `${k * 0.12}s` }} />
              ))}
            </div>
            <div className="ra-fall__label">{t('home.upTo')}</div>
          </div>
        </div>

        {lots.map((lot) => (
          <FeaturedSlide key={lot.id} lot={lot} go={go} />
        ))}
      </div>

      {count > 1 && (
        <>
          <button className="ra-slider__arrow ra-slider__arrow--prev" aria-label={t('common.back')} onClick={() => setIndex((i - 1 + count) % count)}>
            <I name="left" />
          </button>
          <button className="ra-slider__arrow ra-slider__arrow--next" aria-label={t('common.next')} onClick={() => setIndex((i + 1) % count)}>
            <I name="right" />
          </button>
          <div className="ra-slider__dots">
            {Array.from({ length: count }, (_, k) => (
              <button key={k} className={k === i ? 'is-on' : ''} aria-label={t('common.slide', { n: k + 1 })} aria-current={k === i ? 'true' : undefined} onClick={() => setIndex(k)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function FeaturedSlide({ lot, go }: { lot: Lot; go: Go }) {
  const db = useDB();
  const now = useNow();
  const p = product(db, lot.productId);
  return (
    <div className="ra-slide">
      <div className="ra-slide__text">
        <div className="ra-eyebrow">
          <span className="ra-dot" /> {t('home.liveLeft', { time: countdown(lot.endAt - now) })}
        </div>
        <h2>{productName(p)}</h2>
        <div className="ra-slide__price">
          <span className="ra-price">{money(currentPrice(lot))}</span>
          <s className="ra-muted">{money(p.basePrice)}</s>
          <span className="ra-sale">−{pct(discount(lot, p.basePrice))}</span>
        </div>
        <p>{t('home.featuredText', { count: supplierCount(lot), left: t('common.nPcs', { count: remaining(lot) }) })}</p>
        <div className="ra-slide__actions">
          <button className="ra-btn ra-btn--primary ra-btn--lg" onClick={() => go({ page: 'lot', lotId: lot.id })}>
            <I name="auction" /> {t('home.toAuction')} <I name="next" />
          </button>
        </div>
      </div>
      <div className="ra-slide__visual">
        <ProductImage product={p} large />
        <span className="ra-slide__tag ra-sale">−{pct(discount(lot, p.basePrice))}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live platform stats: participants keep joining, orders keep coming.
// ---------------------------------------------------------------------------

function LivePanel({ go }: { go: Go }) {
  const db = useDB();
  const now = useNow();
  let suppliers = 0;
  let buyers = 0;
  let newSuppliers = 0;
  let newBuyers = 0;
  for (const a of db.accounts) {
    const fresh = (a.joinedAt ?? 0) > now - 60_000;
    if (a.role === 'supplier') {
      suppliers++;
      if (fresh) newSuppliers++;
    } else {
      buyers++;
      if (fresh) newBuyers++;
    }
  }
  const ordersMin = db.lots.reduce((s, l) => s + l.orders.filter((o) => now - o.ts < 60_000).length, 0);
  const live = db.lots.filter((l) => isActive(l, now)).length;
  const events = db.feed.filter((f) => f.kind !== 'bid').slice(0, 6);

  const stats: [number, Key, number | null, IconName][] = [
    [suppliers, 'home.statSellers', newSuppliers, 'seller'],
    [buyers, 'home.statBuyers', newBuyers, 'users'],
    [live, 'home.statLive', null, 'auction'],
    [ordersMin, 'home.statOrders', null, 'take'],
  ];

  return (
    <section className="ra-live">
      <div className="ra-live__stats">
        <div className="ra-live__title">
          <span className="ra-dot" /> {t('home.liveTitle')}
        </div>
        <div className="ra-live__grid">
          {stats.map(([v, label, plus, icon]) => (
            <div key={label} className="ra-live__stat">
              <I name={icon} className="ra-live__icon" />
              <b className="ra-mono">{fmtNum(v)}</b>
              <span>{t(label, { count: v })}</span>
              {plus ? <em>{t('home.perMinute', { n: plus })}</em> : null}
            </div>
          ))}
        </div>
      </div>
      <ul className="ra-live__feed">
        {events.map((f) => (
          <li key={f.id} className={`ra-live__ev ra-live__ev--${f.kind}`} onClick={() => f.lotId && go({ page: 'lot', lotId: f.lotId })}>
            <span className="ra-mono ra-muted">{fmtTime(f.ts)}</span>
            <span>{message(db, f.key, f.params)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

function HowItWorks() {
  const { role } = useSession();
  const cols = [
    { role: 'buyer', title: t('home.howBuyer'), steps: [t('home.howB1'), t('home.howB2'), t('home.howB3'), t('home.howB4')] },
    { role: 'supplier', title: t('home.howSeller'), steps: [t('home.howS1'), t('home.howS2'), t('home.howS3'), t('home.howS4')] },
  ];
  return (
    <section className="ra-how">
      <h2 className="ra-section-title">{t('home.howTitle')}</h2>
      <div className="ra-how__cols">
        {cols.map((c) => (
          <div key={c.role} className={`ra-how__col${c.role === role ? ' is-current' : ''}`}>
            <div className="ra-how__head">
              <h3>
                <I name={c.role === 'buyer' ? 'buyer' : 'seller'} /> {c.title}
              </h3>
              {c.role === role && <span className="ra-pill ra-pill--accent">{t('home.thisIsYou')}</span>}
            </div>
            <ol>
              {c.steps.map((s, k) => (
                <li key={s}>
                  <span className="ra-how__n">{k + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Store-like product grid
// ---------------------------------------------------------------------------

function Showcase({ go }: { go: Go }) {
  const db = useDB();
  const now = useNow();
  const [category, setCategory] = useState('');
  const categories = [...new Set(db.products.map((p) => p.category))];

  const items = db.products
    .filter((p) => !category || p.category === category)
    .map((p) => ({ p, lot: latestLot(db, p.id, now) }))
    .filter((x) => x.lot)
    .sort((a, b) => {
      const aa = isActive(a.lot!, now);
      const bb = isActive(b.lot!, now);
      if (aa !== bb) return aa ? -1 : 1;
      return aa ? a.lot!.endAt - b.lot!.endAt : b.lot!.endAt - a.lot!.endAt;
    });

  const liveCount = db.lots.filter((l) => isActive(l, now)).length;

  return (
    <section className="ra-showcase">
      <div className="ra-showcase__head">
        <h2 className="ra-section-title">
          {t('home.showcaseTitle')} <span className="ra-count">{t('home.liveCount', { count: liveCount })}</span>
        </h2>
        <div className="ra-cats">
          <button className={!category ? 'is-on' : ''} onClick={() => setCategory('')}>
            {t('common.all')}
          </button>
          {categories.map((c) => (
            <button key={c} className={category === c ? 'is-on' : ''} onClick={() => setCategory(c)}>
              {categoryName(c)}
            </button>
          ))}
        </div>
      </div>

      {items.length ? (
        <div className="ra-grid">
          {items.map(({ p, lot }) => (
            <ProductCard key={p.id} p={p} lot={lot!} go={go} />
          ))}
        </div>
      ) : (
        <Empty title={t('home.emptyTitle')}>{t('home.emptyText')}</Empty>
      )}
    </section>
  );
}

function ProductCard({ p, lot, go }: { p: Product; lot: Lot; go: Go }) {
  const db = useDB();
  const now = useNow();
  const session = useSession();
  const active = isActive(lot, now);
  const open = () => go({ page: 'lot', lotId: lot.id });
  const rem = remaining(lot);

  let mine: string | null = null;
  if (session.role === 'buyer' && lot.orders.some((o) => o.buyerId === session.buyerId)) mine = active ? t('card.madeIt') : t('card.invoiceReady');
  if (session.role === 'supplier' && lot.bids.some((b) => b.supplierId === session.supplierId))
    mine = leaderId(lot) === session.supplierId ? (active ? t('seller.leading') : t('card.won')) : active ? t('card.outbid') : null;

  return (
    <article className={`ra-product${active ? '' : ' is-ended'}`}>
      <div className="ra-product__media" onClick={open}>
        <ProductImage product={p} />
        <div className="ra-product__tags">
          {active ? (
            <span className="ra-pill ra-pill--live">
              <span className="ra-dot" /> {countdown(lot.endAt - now)}
            </span>
          ) : (
            <span className="ra-pill">{t('common.ended')}</span>
          )}
          <span className="ra-sale">−{pct(discount(lot, p.basePrice))}</span>
        </div>
        {mine && <span className="ra-product__mine">{mine}</span>}
      </div>
      <div className="ra-product__body">
        <div className="ra-muted ra-small">{categoryName(p.category)}</div>
        <h3 onClick={open}>{productName(p)}</h3>
        <div className="ra-product__price">
          <span className="ra-price">{money(currentPrice(lot))}</span>
          <s>{money(p.basePrice)}</s>
        </div>
        <div className="ra-muted ra-small">
          {active ? t('card.cheapest') : t('card.sold')}: {nameOf(db, leaderId(lot))} · {t('card.sellers', { count: supplierCount(lot) })}
        </div>
        <div className={`ra-minivol${rem === 0 ? ' is-out' : rem / lot.volume < 0.25 ? ' is-low' : ''}`}>
          <div className="ra-minivol__text">
            {rem === 0 ? t('lot.soldOut') : t('card.left', { left: fmtNum(rem), total: fmtNum(lot.volume) })}
          </div>
          <div className="ra-progress">
            <div className="ra-progress__fill" style={{ width: `${(rem / lot.volume) * 100}%` }} />
          </div>
        </div>
        <button className={`ra-btn ra-btn--block ${active ? 'ra-btn--primary' : 'ra-btn--ghost'}`} onClick={open}>
          <I name={active ? (rem === 0 ? 'queue' : 'auction') : 'chart'} />{' '}
          {active ? (rem === 0 ? t('buyer.joinQueue') : t('home.toAuction')) : t('card.results')}
        </button>
      </div>
    </article>
  );
}
