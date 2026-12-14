import { useEffect, useRef, useState, type RefObject } from 'react';
import { asset } from '../assets';
import { categoryIcons, defaultCategoryIcon, FontAwesomeIcon } from './Icon';
import type { Product } from '../types';
import { productName } from '../i18n/names';

const HUES: Record<string, number> = {
  Смартфоны: 220,
  Аудио: 265,
  Телевизоры: 195,
  'Техника для дома': 160,
  Кухня: 25,
  Обувь: 350,
  Гаджеты: 45,
  Игры: 290,
  Ноутбуки: 210,
  Одежда: 5,
  Транспорт: 130,
};

export function hueFor(category: string) {
  if (category in HUES) return HUES[category];
  let h = 0;
  for (const ch of category) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Photos of the demo products (CC0 / public domain, see public/img/products/CREDITS.md). Products added by sellers fall back to the illustration. */
const PHOTOS: Record<string, string> = {
  'p-phone': 'phone',
  'p-buds': 'buds',
  'p-tv': 'tv',
  'p-robot': 'robot',
  'p-coffee': 'coffee',
  'p-sneakers': 'sneakers',
  'p-watch': 'watch',
  'p-console': 'console',
  'p-laptop': 'laptop',
  'p-jacket': 'jacket',
  'p-toaster': 'toaster',
  'p-scooter': 'scooter',
};

// Remember what has already loaded, so returning to a page doesn't flash the preloader again.
const loaded = new Set<string>();

/**
 * Lazy loading: the photo starts downloading only when its box comes within ~300 px of the viewport.
 * (Native loading="lazy" starts much earlier — up to a few screens away.) One shared observer for all images.
 */
const waiting = new Map<Element, () => void>();
const observer =
  typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            waiting.get(e.target)?.();
            waiting.delete(e.target);
            observer!.unobserve(e.target);
          }
        },
        { rootMargin: '300px 300px' },
      )
    : null;

function useNearViewport(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  const [near, setNear] = useState(!enabled || !observer);
  useEffect(() => {
    const el = ref.current;
    if (near || !el || !observer) return;
    waiting.set(el, () => setNear(true));
    observer.observe(el);
    return () => {
      waiting.delete(el);
      observer.unobserve(el);
    };
  }, [near, ref]);
  return near;
}

/**
 * Product picture: a skeleton with a shimmer while the photo loads, then a fade-in.
 * The browser loads it lazily (only when it gets close to the screen); thumbnails use a small file.
 * If the photo fails or the product has none, the category illustration is shown.
 */
export function ProductImage({
  product,
  small = false,
  large = false,
  eager = false,
}: {
  product: Product;
  small?: boolean;
  large?: boolean;
  eager?: boolean;
}) {
  const hue = hueFor(product.category);
  const key = PHOTOS[product.id];
  const src = key ? asset(`img/products/${key}${small ? '-sm' : ''}.webp`) : null;
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(() => (src && loaded.has(src) ? 'ready' : 'loading'));
  const ref = useRef<HTMLImageElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const near = useNearViewport(box, !!src && !eager && !loaded.has(src));

  useEffect(() => {
    if (!src || !near) return;
    setState(loaded.has(src) ? 'ready' : 'loading');
    // A cached image may finish before React attaches onLoad.
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) {
      loaded.add(src);
      setState('ready');
    }
  }, [src, near]);

  const showPhoto = src && state !== 'error';
  return (
    <div
      ref={box}
      className={`ra-img${small ? ' ra-img--small' : ''}${showPhoto ? ' ra-img--photo' : ''}${showPhoto && state === 'loading' ? ' is-loading' : ''}`}
      style={{ ['--h' as string]: hue }}
      aria-hidden={!showPhoto}
    >
      {showPhoto ? (
        <>
          {near && (
            <img
              ref={ref}
              src={src}
              srcSet={small ? undefined : `${asset(`img/products/${key}-sm.webp`)} 320w, ${src} 960w`}
              sizes={small ? undefined : large ? '(max-width: 760px) 100vw, 600px' : '(max-width: 760px) 50vw, 400px'}
              alt={productName(product)}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              onLoad={() => {
                loaded.add(src);
                setState('ready');
              }}
              onError={() => setState('error')}
            />
          )}
          {state === 'loading' && <span className="ra-img__spinner" />}
        </>
      ) : (
<FontAwesomeIcon icon={categoryIcons[product.category] ?? defaultCategoryIcon} className="ra-img__icon" />
      )}
    </div>
  );
}
