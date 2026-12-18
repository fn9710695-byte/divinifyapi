import type { Metadata } from 'next';
import Link from 'next/link';
import { PRODUCT_CATEGORIES, artFor, categoryLabel, formatINR } from '@divinifyy/shared';
import { AddToCartButton } from '@/components/AddToCartButton';
import { ArtTags } from '@/components/ArtTags';
import { ProductArt } from '@/components/three/ProductArt';
import { ProductListing, api } from '@/lib/api';
import { FALLBACK_PRODUCTS, ShopItem } from '@/lib/fallback';

export const metadata: Metadata = { title: 'Shop' };
export const revalidate = 60;

export default async function Shop({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q, category } = await searchParams;
  const valid = PRODUCT_CATEGORIES.some((c) => c.key === category) ? category : undefined;
  const qs = new URLSearchParams();
  if (q) qs.set('q', q);
  if (valid) qs.set('category', valid);

  let live: ProductListing[] | null = null;
  try {
    live = await api<ProductListing[]>(`/listings${qs.size ? `?${qs}` : ''}`, { revalidate: 60 });
  } catch {
    live = null;
  }
  // Use the launch catalogue when the API is unreachable, or the shop has no products at all.
  let shopEmpty = live !== null && live.length === 0;
  if (shopEmpty && qs.size) {
    shopEmpty = await api<ProductListing[]>('/listings', { revalidate: 60 }).then((all) => all.length === 0, () => false);
  }
  const preview = live === null || shopEmpty;
  const matches = (p: ShopItem) =>
    (!valid || p.category === valid) && (!q || `${p.title} ${p.description}`.toLowerCase().includes(q.toLowerCase()));
  const products: ShopItem[] = preview ? FALLBACK_PRODUCTS.filter(matches) : (live ?? []);
  {
    // Browse in category order (Qurans first), then by price.
    const rank = (c: string | null) => {
      const i = PRODUCT_CATEGORIES.findIndex((x) => x.key === c);
      return i === -1 ? 99 : i;
    };
    products.sort((x, y) => rank(x.category) - rank(y.category) || x.pricePaise - y.pricePaise);
  }

  return (
    <>
      <div className="eyebrow">Islamic essentials</div>
      <h1>{valid ? categoryLabel(valid) : 'Shop'}</h1>
      <p className="muted">
        Qurans, prayer mats, tasbih, modest wear, attar, azan clocks, dates and gift hampers from verified sellers.
        Turn any product to see it from every side.
      </p>
      <form className="search" action="/shop">
        {valid && <input type="hidden" name="category" value={valid} />}
        <input name="q" defaultValue={q ?? ''} placeholder="Search products, e.g. tasbih or Ajwa" />
        <button type="submit">Search</button>
      </form>
      <div className="chips" style={{ marginBottom: 20 }}>
        <Link href="/shop" className={`chip ${!valid ? 'active' : ''}`}>All</Link>
        {PRODUCT_CATEGORIES.map((c) => (
          <Link key={c.key} href={`/shop?category=${c.key}`} className={`chip ${valid === c.key ? 'active' : ''}`}>
            {c.label}
          </Link>
        ))}
      </div>

      {preview && (
        <p className="notice">Online ordering opens soon. Browse our launch catalogue below.</p>
      )}
      {products.length === 0 ? (
        <p className="muted">No products found.</p>
      ) : (
        <div className="grid">
          {products.map((p) => (
            <div key={p.id} className="card product tilt">
              <Link href={`/shop/${p.id}`} className="art-wrap" aria-label={p.title}>
                <ProductArt art={artFor(p.category, p.type)} title={p.title} />
                <ArtTags pricePaise={p.pricePaise} stock={p.stock} type={p.type} category={p.category} title={`${p.title} ${p.description ?? ''}`} />
              </Link>
              <div className="body">
                <span className="badge">{categoryLabel(p.category)}</span>
                <h3>
                  <Link href={`/shop/${p.id}`}>{p.title}</Link>
                </h3>
                <span className="muted" style={{ fontSize: 13 }}>
                  Sold by <Link href={`/s/${p.store.slug}`}>{p.store.name}</Link>
                </span>
                <div className="row">
                  <span className="price">{formatINR(p.pricePaise)}</span>
                  {'preview' in p && p.preview ? (
                    <span className="badge gold">Coming soon</span>
                  ) : p.type === 'PHYSICAL' && p.stock === 0 ? (
                    <span className="muted">Out of stock</span>
                  ) : (
                    <AddToCartButton
                      line={{ listingId: p.id, title: p.title, pricePaise: p.pricePaise, storeName: p.store.name, type: p.type as 'DIGITAL' | 'PHYSICAL' }}
                    />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: 13, marginTop: 24 }}>
        Product images are 3D illustrations; sellers set their own prices.
      </p>
    </>
  );
}
