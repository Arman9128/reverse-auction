import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { setAssetsUrl } from './assets'; // reads document.currentScript while the script is still executing

export { setAssetsUrl };
import { App } from './App';
import { ready } from './i18n';
import { startSimulation } from './sim';
import css from './styles.css?inline';

const STYLE_ID = 'reverse-auction-styles';
let root: Root | null = null;

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

/** Mounts the widget. Called automatically for <div id="auction-root">. */
export function mount(target: HTMLElement | string = '#auction-root') {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!el) {
    console.warn('[auction] mount target not found:', target);
    return;
  }
  if (root) root.unmount();
  injectStyles();
  root = createRoot(el);
  const r = root;
  // English / Armenian: their file is fetched first (a few KB); Russian renders at once.
  void ready().then(() => {
    if (root !== r) return;
    r.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    startSimulationWhenIdle();
  });
}

/**
 * Bots start after the page has loaded and the browser is idle, so the first paint and the first interactions
 * are not competing with the simulation (and with saving its state every second).
 */
function startSimulationWhenIdle() {
  const go = () => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(startSimulation, { timeout: 2500 });
    else setTimeout(startSimulation, 1200);
  };
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}

function autoMount() {
  if (document.getElementById('auction-root')) mount('#auction-root');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
else autoMount();
