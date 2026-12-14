import { useState } from 'react';
import { t, type Key } from '../i18n';
import type { Go } from '../nav';
import { fmtNum, money } from '../utils';
import { I, type IconName } from './Icon';

/** Commission on paid orders used in the revenue example (demo figure). */
const TAKE_RATE = 0.05;

export function InvestorsPage({ go }: { go: Go }) {
  const cards = (prefix: string, icons: IconName[]) =>
    icons.map((icon, i) => (
      <div key={i} className="ra-invcard">
        <I name={icon} className="ra-invcard__icon" />
        <b>{t(`${prefix}${i + 1}Title` as Key)}</b>
        <p className="ra-muted">{t(`${prefix}${i + 1}Text` as Key)}</p>
      </div>
    ));

  return (
    <div className="ra-page ra-investors">
      <header className="ra-pagehero">
        <div className="ra-eyebrow">
          <I name="chart" /> {t('inv2.eyebrow')}
        </div>
        <h1>{t('inv2.title')}</h1>
        <p>{t('inv2.lead')}</p>
        <div className="ra-slide__actions">
          <button className="ra-btn ra-btn--primary ra-btn--lg" onClick={() => go({ page: 'home' })}>
            <I name="auction" /> {t('inv2.openDemo')}
          </button>
          <button className="ra-btn ra-btn--ghost ra-btn--lg" onClick={() => go({ page: 'jobs' })}>
            <I name="jobs" /> {t('inv2.team')}
          </button>
        </div>
      </header>

      <section>
        <h2 className="ra-section-title">{t('inv2.problemTitle')}</h2>
        <div className="ra-invgrid">{cards('inv2.problem', ['money', 'clock', 'box'])}</div>
      </section>

      <section>
        <h2 className="ra-section-title">{t('inv2.solutionTitle')}</h2>
        <div className="ra-invgrid">{cards('inv2.solution', ['logo', 'fire', 'rating'])}</div>
      </section>

      <section className="ra-box">
        <h2 className="ra-section-title">{t('inv2.modelTitle')}</h2>
        <p className="ra-muted">{t('inv2.modelLead')}</p>
        <div className="ra-invgrid ra-invgrid--model">{cards('inv2.model', ['percent', 'fire', 'chart'])}</div>
        <Example />
      </section>

      <section>
        <h2 className="ra-section-title">{t('inv2.marketTitle')}</h2>
        <div className="ra-invgrid">{cards('inv2.market', ['target', 'sale', 'globe'])}</div>
      </section>

      <section>
        <h2 className="ra-section-title">{t('inv2.roadmapTitle')}</h2>
        <ol className="ra-roadmap">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className={n === 1 ? 'is-done' : ''}>
              <span className="ra-roadmap__dot">{n === 1 ? <I name="ok" /> : n}</span>
              <span className="ra-roadmap__when ra-mono">{t(`inv2.road${n}When` as Key)}</span>
              <b>{t(`inv2.road${n}Title` as Key)}</b>
              <p className="ra-muted">{t(`inv2.road${n}Text` as Key)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ra-box ra-jobs__open">
        <div>
          <h3 className="ra-h3">{t('inv2.ctaTitle')}</h3>
          <p className="ra-muted">{t('inv2.ctaText')}</p>
        </div>
        <button className="ra-btn ra-btn--primary" onClick={() => go({ page: 'home' })}>
          <I name="auction" /> {t('inv2.openDemo')}
        </button>
      </section>
    </div>
  );
}

/** "How much the platform earns": monthly paid orders → commission. Figures are an illustration. */
function Example() {
  const [gmv, setGmv] = useState(50_000_000);
  const revenue = gmv * TAKE_RATE;
  return (
    <div className="ra-calc">
      <label className="ra-calc__row">
        <span>{t('inv2.calcGmv')}</span>
        <b className="ra-mono">{money(gmv)}</b>
      </label>
      <input
        type="range"
        min={5_000_000}
        max={500_000_000}
        step={5_000_000}
        value={gmv}
        onChange={(e) => setGmv(Number(e.target.value))}
        aria-label={t('inv2.calcGmv')}
      />
      <div className="ra-calc__row">
        <span>{t('inv2.calcRevenue', { pct: fmtNum(TAKE_RATE * 100) })}</span>
        <b className="ra-mono ra-good">{money(revenue)}</b>
      </div>
      <p className="ra-muted ra-small">{t('inv2.calcNote')}</p>
    </div>
  );
}
