import { useCallback, useEffect, useRef, useState } from 'react';
import { AuctionPage } from './components/AuctionPage';
import { BuyerCabinet } from './components/BuyerCabinet';
import { Home } from './components/Home';
import { SupplierCabinet } from './components/SupplierCabinet';
import { Footer } from './components/Footer';
import { Select } from './components/Select';
import { I, type IconName } from './components/Icon';
import { Toasts, toast } from './components/ui';
import { urlOf, viewFromHash, type View } from './nav';
import { NotFound } from './components/NotFound';
import { JobsPage } from './components/Jobs';
import { InvestorsPage } from './components/Investors';
import { dismissAllNotices, dismissNotice, resetDemo, setSession, useDB, useNow, useSession } from './store';
import type { NoticeKind, Role } from './types';
import { isActive, leaderId, product, reliabilityLabel } from './utils';
import { LANGS, setLang, t, useLang, type Key, type Lang } from './i18n';
import { accountName, cityName, message, personName, productName } from './i18n/names';

const NOTICE_ICONS: Record<NoticeKind, IconName> = {
  'below-min': 'error',
  refused: 'close',
  expired: 'clockO',
  returned: 'returned',
  offer: 'ok',
  missed: 'info',
  blocked: 'blocked',
};

const NOTICE_TITLES: Record<NoticeKind, Key> = {
  'below-min': 'bell.belowMin',
  refused: 'bell.refused',
  expired: 'bell.expired',
  returned: 'bell.returned',
  offer: 'bell.offer',
  missed: 'buyer.missedTitle',
  blocked: 'bell.blocked',
};

export function App() {
  // Re-render the whole widget when the language changes.
  const lang = useLang();
  const db = useDB();
  const now = useNow();
  const session = useSession();
  const [view, setView] = useState<View>(() => viewFromHash() ?? { page: 'home' });
  const rootRef = useRef<HTMLDivElement>(null);

  const role = session.role;
  const accountId = role === 'buyer' ? session.buyerId : session.supplierId;
  const demoAccounts = db.accounts.filter((a) => a.role === role && !a.bot);

  const go = useCallback((v: View) => {
    setView(v);
    const url = urlOf(v);
    if (v.page !== 'notFound' && url !== location.pathname + location.search + location.hash) history.pushState(null, '', url);
    const el = rootRef.current;
    if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY), behavior: 'auto' });
  }, []);

  // Back / forward between pages that have an address, and links like <a href="#jobs"> in the host site's menu.
  useEffect(() => {
    const onNav = () => setView(viewFromHash() ?? { page: 'home' });
    window.addEventListener('hashchange', onNav);
    window.addEventListener('popstate', onNav);
    return () => {
      window.removeEventListener('hashchange', onNav);
      window.removeEventListener('popstate', onNav);
    };
  }, []);

  // Tell the user when "their" auction ends: buyer → invoice is ready, supplier → won / lost.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ended = db.lots.filter((l) => now >= l.endAt);
    if (!seen.current) {
      seen.current = new Set(ended.map((l) => l.id));
      return;
    }
    for (const l of ended) {
      if (seen.current.has(l.id)) continue;
      seen.current.add(l.id);
      const name = productName(product(db, l.productId));
      if (role === 'buyer' && l.orders.some((o) => o.buyerId === session.buyerId)) {
        toast(t('toast.endedBuyer', { product: name }), 'alert', { label: t('toast.toPayment'), run: () => go({ page: 'cabinet' }) });
      } else if (role === 'supplier' && l.bids.some((b) => b.supplierId === session.supplierId)) {
        toast(leaderId(l) === session.supplierId ? t('toast.wonSeller', { product: name }) : t('toast.lostSeller', { product: name }), 'info');
      }
    }
  }, [db, now, role, session.buyerId, session.supplierId, go]);

  // New notices for the current account → toasts. "Below your minimum" and "units freed for you" are actionable.
  const toasted = useRef(new Set<string>());
  const notices = db.notices.filter((n) => n.accountId === accountId && !n.read);
  useEffect(() => {
    for (const n of notices) {
      if (toasted.current.has(n.id)) continue;
      toasted.current.add(n.id);
      if (Date.now() - n.ts > 30_000) continue; // old ones live in the bell only
      const open = () => go(n.kind === 'offer' ? { page: 'cabinet' } : { page: 'lot', lotId: n.lotId });
      const text = message(db, n.key, n.params);
      if (n.kind === 'below-min') toast(text, 'alert', { label: t('seller.continue'), run: open });
      else if (n.kind === 'offer') toast(text, 'alert', { label: t('toast.toPayment'), run: open });
      else if (n.kind === 'blocked') toast(text, 'error');
      else toast(text, 'info');
    }
  }, [notices, go]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bellOpen, setBellOpen] = useState(false);

  // Mobile menu (burger): closes on navigation, Esc, and when the screen becomes wide enough for the full header.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [view]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    const wide = window.matchMedia('(min-width: 1366px)');
    const onWide = () => wide.matches && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    document.documentElement.classList.add('ra-menu-lock');
    return () => {
      window.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
      document.documentElement.classList.remove('ra-menu-lock');
    };
  }, [menuOpen]);

  const reset = () => {
    if (window.confirm(t('header.resetConfirm'))) {
      resetDemo();
      seen.current = null;
      go({ page: 'home' });
      toast(t('header.resetDone'));
    }
  };

  const switchRole = (r: Role) => setSession({ role: r });
  const switchAccount = (id: string) => setSession(role === 'buyer' ? { buyerId: id } : { supplierId: id });

  // Small counter on the cabinet tab: invoices for buyers, running auctions for suppliers.
  const badge =
    role === 'buyer'
      ? db.lots.filter((l) => now >= l.endAt && l.orders.some((o) => o.buyerId === session.buyerId)).length
      : db.lots.filter((l) => isActive(l, now) && l.bids.some((b) => b.supplierId === session.supplierId)).length;

  return (
    <div className="ra-app" ref={rootRef} lang={lang}>
      <header className={`ra-header${menuOpen ? ' is-menu-open' : ''}`}>
        {menuOpen && <div className="ra-menu-backdrop" onClick={() => setMenuOpen(false)} />}
        <div className="ra-header__inner">
          <button className="ra-brand" onClick={() => go({ page: 'home' })}>
            <span className="ra-brand__logo" aria-hidden>
              <I name="logo" />
            </span>
            <span className="ra-brand__text">
              <b>{t('meta.brand')}</b>
              <small>{t('header.marketplace')}</small>
            </span>
            <span className="ra-bf ra-bf--logo">{t('common.blackFriday')}</span>
          </button>

          <div id="ra-menu" className={`ra-header__menu${menuOpen ? ' is-open' : ''}`}>
          <nav className="ra-nav" aria-label={t('header.menu')}>
            <button className={view.page === 'home' || view.page === 'lot' ? 'is-on' : ''} onClick={() => go({ page: 'home' })}>
              <I name="products" /> {t('header.products')}
            </button>
            <button className={view.page === 'cabinet' ? 'is-on' : ''} onClick={() => go({ page: 'cabinet' })}>
              <I name="user" /> {t('header.cabinet')}
              {badge > 0 && <span className="ra-badge">{badge}</span>}
            </button>
          </nav>

          <div className="ra-who">
            <span className="ra-who__label">{t('header.signedInAs')}</span>
            <span className="ra-menu__label">{t('header.role')}</span>
            <div className="ra-seg" role="group" aria-label={t('header.role')}>
              <button className={role === 'buyer' ? 'is-on' : ''} aria-pressed={role === 'buyer'} onClick={() => switchRole('buyer')}>
                <I name="buyer" /> {t('cab.buyerRole')}
              </button>
              <button className={role === 'supplier' ? 'is-on' : ''} aria-pressed={role === 'supplier'} onClick={() => switchRole('supplier')}>
                <I name="seller" /> {t('header.seller')}
              </button>
            </div>
            <span className="ra-menu__label">{t('header.account')}</span>
            <Select
              className="ra-dd--account"
              align="right"
              label={t('header.account')}
              value={accountId}
              onChange={switchAccount}
              options={demoAccounts.map((a) => ({
                value: a.id,
                label: accountName(a),
                icon: <I name={a.role === 'buyer' ? 'user' : 'seller'} />,
                hint: a.role === 'buyer' ? `${cityName(a.city)} · ${reliabilityLabel(a).text}` : `${personName(a)} · ${cityName(a.city)}`,
              }))}
            />
            <span className="ra-menu__label">{t('header.language')}</span>
            <LangSwitch lang={lang} />
            <button className="ra-btn ra-btn--ghost ra-btn--small" title={t('header.resetTitle')} onClick={reset}>
              <I name="reset" />
              <span className="ra-hide-narrow">{t('header.reset')}</span>
            </button>
          </div>
          </div>

          <div className="ra-header__tools">
              <div className="ra-bell">
                  <button
                    className={`ra-bell__btn${notices.length ? ' has-new' : ''}`}
                    aria-label={t('bell.title')}
                    onClick={() => setBellOpen((v) => !v)}
                  >
                    <I name={notices.length ? 'bellOn' : 'bell'} />
                    {notices.length > 0 && <span className="ra-badge ra-badge--hot">{notices.length}</span>}
                  </button>
                  {bellOpen && (
                    <div className="ra-bell__menu">
                      <div className="ra-bell__head">{t('bell.title')}</div>
                      {notices.length ? (
                        <>
                          {notices.map((n) => {
                            const action =
                              n.kind === 'below-min'
                                ? t('seller.continue')
                                : n.kind === 'offer'
                                  ? t('toast.toPayment')
                                  : n.kind === 'returned'
                                    ? t('bell.relaunch')
                                    : t('common.open');
                            return (
                              <div key={n.id} className={`ra-bell__item ra-bell__item--${n.kind}`}>
                                <div className="ra-strong ra-bell__title">
                                  <I name={NOTICE_ICONS[n.kind]} /> {t(NOTICE_TITLES[n.kind])}
                                </div>
                                <div className="ra-small ra-muted">{message(db, n.key, n.params)}</div>
                                <div className="ra-action__row">
                                  <button
                                    className={`ra-btn ra-btn--small ${n.kind === 'below-min' || n.kind === 'offer' ? 'ra-btn--hot' : 'ra-btn--ghost'}`}
                                    onClick={() => {
                                      setBellOpen(false);
                                      dismissNotice(n.id);
                                      go(n.kind === 'offer' || n.kind === 'returned' ? { page: 'cabinet' } : { page: 'lot', lotId: n.lotId });
                                    }}
                                  >
                                    {action}
                                  </button>
                                  <button className="ra-btn ra-btn--link" onClick={() => dismissNotice(n.id)}>
                                    {t('common.hide')}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {notices.length > 1 && (
                            <button className="ra-btn ra-btn--link ra-bell__all" onClick={() => dismissAllNotices(accountId)}>
                              {t('bell.hideAll')}
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="ra-small ra-muted ra-bell__empty">{role === 'supplier' ? t('bell.emptySeller') : t('bell.emptyBuyer')}</div>
                      )}
                    </div>
                  )}
                </div>
            <button
              className="ra-burger"
              aria-label={menuOpen ? t('header.closeMenu') : t('header.openMenu')}
              aria-expanded={menuOpen}
              aria-controls="ra-menu"
              onClick={() => {
                setBellOpen(false);
                setMenuOpen((v) => !v);
              }}
            >
              <span className="ra-burger__lines" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              {!menuOpen && badge + notices.length > 0 && <span className="ra-burger__dot" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <main className="ra-container">
        {view.page === 'home' && <Home go={go} />}
        {view.page === 'lot' && <AuctionPage lotId={view.lotId} go={go} />}
        {view.page === 'jobs' && <JobsPage jobId={view.jobId} go={go} />}
        {view.page === 'investors' && <InvestorsPage go={go} />}
        {view.page === 'notFound' && <NotFound go={go} />}
        {view.page === 'cabinet' &&
          (role === 'buyer' ? <BuyerCabinet key={session.buyerId} go={go} /> : <SupplierCabinet key={session.supplierId} go={go} />)}
      </main>

      <Footer go={go} onReset={reset} />
      <Toasts />
    </div>
  );
}

/** Language switch: a globe button with the current language code; opens a menu with the three languages. */
function LangSwitch({ lang }: { lang: Lang }) {
  return (
    <Select
      className="ra-dd--lang"
      align="right"
      label={t('header.language')}
      value={lang}
      onChange={(v) => setLang(v as Lang)}
      display={
        <>
          <I name="globe" /> {LANGS.find((l) => l.code === lang)!.short}
        </>
      }
      options={LANGS.map((l) => ({ value: l.code, label: l.label, icon: <span className="ra-dd__code">{l.short}</span> }))}
    />
  );
}
