export type View =
  | { page: 'home' }
  | { page: 'lot'; lotId: string }
  | { page: 'cabinet' }
  | { page: 'jobs'; jobId?: string }
  | { page: 'investors' }
  | { page: 'notFound' };
export type Go = (view: View) => void;

/** The address the server answered 404 for (WordPress theme sets ReverseAuctionConfig.notFound), if any. */
const notFoundPath = window.ReverseAuctionConfig?.notFound ? location.pathname : null;

export const isServerNotFound = () => notFoundPath !== null && location.pathname === notFoundPath;

/**
 * The jobs and investors pages have their own addresses (#jobs, #jobs/frontend, #investors), so they can be linked
 * from a site menu or shared. The marketplace pages keep no hash: their state lives in the demo data anyway.
 * An unknown hash shows the 404 page, unless it is an ordinary anchor of the host page (an element with that id).
 */
export function viewFromHash(hash = location.hash): View | null {
  const raw = hash.replace(/^#\/?/, '');
  const [page, id] = raw.split('/');
  if (page === 'jobs') return { page: 'jobs', jobId: id || undefined };
  if (page === 'investors') return { page: 'investors' };
  if (page === '404') return { page: 'notFound' };
  if (raw && !document.getElementById(decodeURIComponent(raw))) return { page: 'notFound' };
  if (isServerNotFound()) return { page: 'notFound' };
  return null;
}

export function hashOf(view: View): string {
  if (view.page === 'jobs') return view.jobId ? `#jobs/${view.jobId}` : '#jobs';
  if (view.page === 'investors') return '#investors';
  return '';
}

/**
 * The URL to show for a view. Leaving a server 404 page goes to the site's front page (without a reload), so the
 * address bar no longer shows the broken link.
 */
export function urlOf(view: View): string {
  const hash = hashOf(view);
  if (view.page !== 'notFound' && isServerNotFound()) {
    const home = window.ReverseAuctionConfig?.homeUrl;
    try {
      const url = new URL(home || '/', location.href);
      if (url.origin === location.origin) return url.pathname + url.search + hash;
    } catch {
      /* fall through */
    }
    return '/' + hash;
  }
  return hash || location.pathname + location.search;
}
