/**
 * Read-only launch catalogue shown when the API can't be reached or the
 * shop has no listings yet, so visitors never see an empty shop. Items are
 * marked `preview`: they can be viewed but not ordered.
 */
import { STARTER_CLASSES, STARTER_PRODUCTS, STARTER_STORE, STARTER_TEACHERS } from '@divinifyy/shared';
import type { ProductListing } from './api';

export type ShopItem = ProductListing & { preview?: boolean };

export const FALLBACK_PRODUCTS: ShopItem[] = STARTER_PRODUCTS.map((p, i) => ({
  id: `starter-p${i}`,
  type: p.digital ? 'DIGITAL' : 'PHYSICAL',
  title: p.title,
  description: p.description,
  pricePaise: p.rupees * 100,
  durationMinutes: null,
  stock: p.digital ? null : p.stock ?? 50,
  category: p.category,
  classSchedule: null,
  store: STARTER_STORE,
  preview: true,
}));

export const FALLBACK_CLASSES: ShopItem[] = STARTER_CLASSES.map((c, i) => {
  const t = STARTER_TEACHERS[c.teacher];
  return {
    id: `starter-c${i}`,
    type: 'CLASS',
    title: c.title,
    description: c.description,
    pricePaise: c.rupeesPerMonth * 100,
    durationMinutes: c.durationMinutes,
    stock: c.seats,
    category: null,
    classSchedule: { ...c.schedule, timeZone: 'Asia/Kolkata' },
    store: { slug: t.slug, name: t.store },
    teacher: { name: t.name, city: t.city, school: 'HANAFI' },
    preview: true,
  };
});

export function fallbackById(id: string): ShopItem | undefined {
  return [...FALLBACK_PRODUCTS, ...FALLBACK_CLASSES].find((x) => x.id === id);
}

/** The live list, or the launch catalogue when the API is down or has nothing yet. */
export function liveOrFallback(live: ProductListing[] | null, fallback: ShopItem[]): { items: ShopItem[]; preview: boolean } {
  return live && live.length ? { items: live, preview: false } : { items: fallback, preview: true };
}
