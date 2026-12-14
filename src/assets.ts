/**
 * Where the widget's images live (img/products/...). The first of these wins:
 *
 * 1. window.ReverseAuctionConfig.assetsUrl — one global setting for the whole site. In WordPress it is printed by
 *    the theme's functions.php (wordpress/theme) from get_template_directory_uri(), so it follows the site's domain automatically.
 * 2. data-assets on the mount element: <div id="auction-root" data-assets="https://cdn.example.com/auction/">
 * 3. data-assets on the script tag: <script src=".../auction.js" data-assets="...">
 * 4. The folder auction.js was loaded from (images are copied next to it as dist/img/...).
 *
 * In development Vite serves them from /public.
 */
declare global {
  interface Window {
    /** Host page settings (the WordPress theme prints them). `lang` is the starting language if the visitor has not chosen one. */
    ReverseAuctionConfig?: {
      assetsUrl?: string;
      lang?: string;
      /** The server answered 404 for this address (WordPress: is_404()); the widget shows its "page not found" page. */
      notFound?: boolean;
      /** Address of the site's front page, for leaving the 404 page without a reload. */
      homeUrl?: string;
      /** Version of the widget files, added to the language file URLs so an update is never served from cache. */
      version?: string;
    };
  }
}

// Must be read while the script is still executing (it is null later, and for async scripts after a reload).
const script = document.currentScript as HTMLScriptElement | null;

const folder = (url: string) => new URL(url, location.href).href.replace(/\/?$/, '/');

let cached: string | null = null;

/** Resolved lazily, so a config printed after the script tag (or a mount element added later) still counts. */
export function assetBase(): string {
  if (cached) return cached;
  const fromConfig = window.ReverseAuctionConfig?.assetsUrl;
  const fromRoot = document.querySelector<HTMLElement>('[data-assets]:not(script)')?.dataset.assets;
  if (fromConfig) cached = folder(fromConfig);
  else if (fromRoot) cached = folder(fromRoot);
  else if (script?.dataset.assets) cached = folder(script.dataset.assets);
  else if (import.meta.env.DEV || !script?.src) cached = new URL(import.meta.env.BASE_URL, location.href).href;
  else cached = new URL('.', script.src).href;
  return cached;
}

/** Sets the image folder from code: ReverseAuction.setAssetsUrl('https://site.com/wp-content/themes/x/auction/'). */
export function setAssetsUrl(url: string) {
  cached = folder(url);
}

export const asset = (path: string) => assetBase() + path.replace(/^\//, '');
