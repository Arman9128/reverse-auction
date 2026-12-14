import { useSyncExternalStore, type ReactNode } from 'react';
import { useNow } from '../store';
import type { Lot } from '../types';
import { countdown, isActive } from '../utils';
import { I, type IconName } from './Icon';
import { t as tr } from '../i18n';

// ---------- timer ----------

export function Timer({ lot, big = false }: { lot: Lot; big?: boolean }) {
  const now = useNow();
  const active = isActive(lot, now);
  const left = lot.endAt - now;
  const progress = Math.min(1, Math.max(0, (now - lot.startAt) / (lot.endAt - lot.startAt)));
  const urgent = active && left < 30_000;
  return (
    <div className={`ra-timer${big ? ' ra-timer--big' : ''}${urgent ? ' is-urgent' : ''}${active ? '' : ' is-ended'}`}>
      <div className="ra-timer__row">
        <span>
          <I name={active ? 'clock' : 'auction'} /> {active ? tr('ui.timeLeft') : tr('lot.ended')}
        </span>
        {active && <b className="ra-mono">{countdown(left)}</b>}
      </div>
      <div className="ra-progress">
        <div className="ra-progress__fill" style={{ width: `${(active ? progress : 1) * 100}%` }} />
      </div>
    </div>
  );
}

export function Status({ lot }: { lot: Lot }) {
  const now = useNow();
  return isActive(lot, now) ? (
    <span className="ra-pill ra-pill--live">
      <span className="ra-dot" /> {tr('ui.live')}
    </span>
  ) : (
    <span className="ra-pill">
      <I name="auction" /> {tr('lot.ended')}
    </span>
  );
}

// ---------- price chart: a step line, the price holds until the next bid ----------

export function PriceChart({ lot, height = 160 }: { lot: Lot; height?: number }) {
  const now = useNow();
  const width = 600;
  const pts = lot.bids.map((b) => ({ t: b.ts, p: b.price }));
  pts.push({ t: Math.min(Math.max(now, lot.startAt + 1), lot.endAt), p: pts[pts.length - 1].p });
  const pMax = lot.startPrice;
  const pMin = Math.min(...pts.map((x) => x.p));
  const span = Math.max(pMax - pMin, lot.step * 4);
  const pad = 6;
  const x = (t: number) => ((t - lot.startAt) / (lot.endAt - lot.startAt)) * width;
  const y = (p: number) => pad + ((pMax - p) / span) * (height - pad * 2);
  let d = `M ${x(pts[0].t)} ${y(pts[0].p)}`;
  for (let i = 1; i < pts.length; i++) d += ` H ${x(pts[i].t)} V ${y(pts[i].p)}`;
  const gid = `ra-g-${lot.id}`;
  return (
    <svg className="ra-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--ra-accent)" stopOpacity=".3" />
          <stop offset="1" stopColor="var(--ra-accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} V ${height} H ${x(pts[0].t)} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke="var(--ra-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// ---------- toasts ----------

interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'error' | 'info' | 'alert';
  action?: { label: string; run: () => void };
}
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
let toastId = 0;

const dropToast = (id: number) => {
  toasts = toasts.filter((t) => t.id !== id);
  toastListeners.forEach((l) => l());
};

/** Shows a toast; one with an action stays longer and has a button. */
export function toast(text: string, kind: Toast['kind'] = 'ok', action?: Toast['action']) {
  const id = ++toastId;
  toasts = [...toasts, { id, text, kind, action }].slice(-4);
  toastListeners.forEach((l) => l());
  setTimeout(() => dropToast(id), action ? 15000 : 4500);
}

/** Runs an action and reports the outcome as a toast. Returns true on success. */
export function attempt(fn: () => void, success: string): boolean {
  try {
    fn();
    toast(success);
    return true;
  } catch (e) {
    toast(e instanceof Error ? e.message : tr('ui.error'), 'error');
    return false;
  }
}

const TOAST_ICONS: Record<'ok' | 'error' | 'info' | 'alert', IconName> = { ok: 'ok', error: 'error', info: 'info', alert: 'bellOn' };

export function Toasts() {
  const list = useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="ra-toasts">
      {list.map((t) => (
        <div key={t.id} className={`ra-toast ra-toast--${t.kind}`}>
          <div className="ra-toast__body">
            <I name={TOAST_ICONS[t.kind]} className="ra-toast__icon" />
            <div>{t.text}</div>
          </div>
          {t.action && (
            <div className="ra-toast__actions">
              <button
                className="ra-btn ra-btn--hot ra-btn--small"
                onClick={() => {
                  t.action!.run();
                  dropToast(t.id);
                }}
              >
                {t.action.label}
              </button>
              <button className="ra-btn ra-btn--link" onClick={() => dropToast(t.id)}>
                {tr('ui.later')}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ra-empty">
      <I name="box" className="ra-empty__icon" />
      <div className="ra-empty__title">{title}</div>
      {children && <div className="ra-empty__text">{children}</div>}
    </div>
  );
}
