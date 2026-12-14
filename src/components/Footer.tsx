import type { Go } from '../nav';
import { setSession, useDB, useNow } from '../store';
import type { Role } from '../types';
import { fmtNum, isActive, money } from '../utils';
import { I, type IconName } from './Icon';
import { t } from '../i18n';

/** Scrolls to a block on the home page (after switching to it). */
function scrollToBlock(go: Go, selector: string) {
  go({ page: 'home' });
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
}

export function Footer({ go, onReset }: { go: Go; onReset: () => void }) {
  const db = useDB();
  const now = useNow();
  const suppliers = db.accounts.filter((a) => a.role === 'supplier').length;
  const buyers = db.accounts.filter((a) => a.role === 'buyer').length;
  const live = db.lots.filter((l) => isActive(l, now)).length;
  // Money buyers saved on paid invoices across the platform.
  const saved = db.lots.reduce((s, l) => {
    const price = l.bids[l.bids.length - 1]?.price ?? l.startPrice;
    const base = db.products.find((p) => p.id === l.productId)?.basePrice ?? l.startPrice;
    return s + l.orders.reduce((x, o) => x + (o.status === 'paid' ? Math.max(0, base - price) * o.qty : 0), 0);
  }, 0);

  const asRole = (role: Role) => {
    setSession({ role });
    go({ page: 'cabinet' });
  };

  const cols: { title: string; icon: IconName; links: { icon: IconName; label: string; run: () => void }[] }[] = [
    {
      title: t('footer.buyers'),
      icon: 'buyer',
      links: [
        { icon: 'products', label: t('footer.deals'), run: () => scrollToBlock(go, '.ra-showcase') },
        { icon: 'info', label: t('home.howTitle'), run: () => scrollToBlock(go, '.ra-how') },
        { icon: 'invoice', label: t('footer.invoices'), run: () => asRole('buyer') },
        { icon: 'queue', label: t('cab.waitlistTitle'), run: () => asRole('buyer') },
      ],
    },
    {
      title: t('footer.sellers'),
      icon: 'seller',
      links: [
        { icon: 'launch', label: t('scab.launch'), run: () => asRole('supplier') },
        { icon: 'chart', label: t('footer.results'), run: () => asRole('supplier') },
        { icon: 'bell', label: t('footer.priceNotices'), run: () => asRole('supplier') },
        { icon: 'users', label: t('home.liveTitle'), run: () => scrollToBlock(go, '.ra-live') },
      ],
    },
    {
      title: t('footer.company'),
      icon: 'logo',
      links: [
        { icon: 'jobs', label: t('jobs.title'), run: () => go({ page: 'jobs' }) },
        { icon: 'chart', label: t('inv2.eyebrow'), run: () => go({ page: 'investors' }) },
        { icon: 'send', label: t('jobs.noFitButton'), run: () => go({ page: 'jobs', jobId: 'open' }) },
      ],
    },
  ];

  return (
    <footer className="ra-footer">
      <div className="ra-footer__glow" aria-hidden />
      <div className="ra-footer__inner">
        <div className="ra-footer__brand">
          <button className="ra-brand" onClick={() => go({ page: 'home' })}>
            <span className="ra-brand__logo" aria-hidden>
              <I name="logo" />
            </span>
            <span className="ra-brand__text">
              <b>{t('meta.brand')}</b>
              <small>{t('header.marketplace')}</small>
            </span>
          </button>
          <p>{t('footer.about')}</p>
          <div className="ra-footer__stats">
            <span>
              <I name="seller" /> <b className="ra-mono">{fmtNum(suppliers)}</b> {t('home.statSellers', { count: suppliers })}
            </span>
            <span>
              <I name="users" /> <b className="ra-mono">{fmtNum(buyers)}</b> {t('home.statBuyers', { count: buyers })}
            </span>
            <span>
              <I name="auction" /> <b className="ra-mono">{fmtNum(live)}</b> {t('home.statLive', { count: live })}
            </span>
            <span className="ra-good">
              <I name="money" /> <b className="ra-mono">{money(saved)}</b> {t('footer.saved')}
            </span>
          </div>
        </div>

        {cols.map((c) => (
          <nav key={c.title} className="ra-footer__col" aria-label={c.title}>
            <h2>
              <I name={c.icon} /> {c.title}
            </h2>
            <ul>
              {c.links.map((l) => (
                <li key={l.label}>
                  <button onClick={l.run}>
                    <I name={l.icon} /> {l.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div className="ra-footer__col">
          <h2>
            <I name="code" /> {t('footer.demo')}
          </h2>
          <ul className="ra-footer__facts">
            <li>
              <I name="data" />
              <span>{t('footer.factData')}</span>
            </li>
            <li>
              <I name="users" />
              <span>{t('footer.factBots')}</span>
            </li>
          </ul>
          <button className="ra-btn ra-btn--ghost ra-btn--small" onClick={onReset}>
            <I name="reset" /> {t('header.reset')}
          </button>
        </div>
      </div>

      <div className="ra-footer__bottom">
        <span>{t('footer.copy', { year: String(new Date(now).getFullYear()) })}</span>
        <span className="ra-footer__tags">
          <span className="ra-bf">
            <I name="sale" /> Black Friday
          </span>
          <span>
            <I name="clockO" /> {t('footer.tagPay')}
          </span>
          <span>
            <I name="rating" /> {t('footer.tagRating')}
          </span>
        </span>
      </div>
    </footer>
  );
}
