import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Copies demo/index.html (a "host site" that embeds the widget via <script>) into dist/. */
function demoPage(): Plugin {
  return {
    name: 'emit-demo-page',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'index.html',
        source: readFileSync(here('./demo/index.html'), 'utf8'),
      });
      this.emitFile({ type: 'asset', fileName: '404.html', source: notFoundPage() });
      // English and Armenian are loaded on demand (src/i18n/index.ts); Russian is inside auction.js.
      for (const l of ['en', 'hy']) {
        const json = JSON.stringify(JSON.parse(readFileSync(here(`./src/i18n/locales/${l}.json`), 'utf8')));
        this.emitFile({ type: 'asset', fileName: `i18n/${l}.json`, source: json });
      }

    },
  };
}

/**
 * dist/404.html: the demo page for a missing address. Static hosts (nginx `error_page`, Netlify, GitHub Pages, Vercel)
 * serve it for unknown paths; the widget then shows its own 404 page. Paths are root-absolute, since the page is
 * served at any depth.
 */
function notFoundPage(): string {
  return readFileSync(here('./demo/index.html'), 'utf8')
    .replace(/<title>[^<]*<\/title>/, '<title>404 — страница не найдена</title>\n    <meta name="robots" content="noindex" />')
    .replace(
      '<script src="./auction.js" defer></script>',
      '<script>window.ReverseAuctionConfig = { notFound: true, homeUrl: "/", assetsUrl: "/" };</script>\n    <script src="/auction.js" defer></script>',
    );
}

/** `npm run dev`: serves /i18n/en.json and /i18n/hy.json straight from src/i18n/locales. */
function devLocales(): Plugin {
  return {
    name: 'dev-locales',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/i18n\/(en|hy)\.json$/.exec((req.url || '').split('?')[0]);
        if (!m) return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(readFileSync(here(`./src/i18n/locales/${m[1]}.json`)));
      });
    },
  };
}

/** `npm run preview`: unknown page addresses get dist/404.html with status 404, like a real static host. */
function previewNotFound(): Plugin {
  return {
    name: 'preview-404',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '/').split('?')[0];
        const isPage = path === '/' || path.endsWith('/') || path.endsWith('.html') || !/\.[a-z0-9]+$/i.test(path);
        if (!isPage || path === '/' || path === '/index.html' || existsSync(here('./dist' + path))) return next();
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(here('./dist/404.html')));
      });
    },
  };
}

/**
 * Escapes every non-ASCII character in auction.js as \uXXXX. The bundle carries Russian and Armenian texts, and a host
 * page without <meta charset="utf-8"> (or a server sending another charset) would otherwise decode them wrongly and
 * break the script. \u escapes are valid in strings, templates, regexps and identifiers alike.
 */
function asciiOnly(): Plugin {
  return {
    name: 'ascii-only-output',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        file.code = file.code.replace(/[^\x00-\x7f]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), demoPage(), asciiOnly(), previewNotFound(), devLocales()],
  // Library mode does not replace this automatically; React needs it to pick the production build.
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  // Product photos (public/img) are copied next to auction.js.
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: here('./src/main.tsx'),
      name: 'ReverseAuction',
      formats: ['iife'],
      fileName: () => 'auction.js',
    },
  },
});
