import type { Metadata } from 'next';
import Link from 'next/link';
import { formatINR } from '@divinifyy/shared';
import { AddToCartButton } from '@/components/AddToCartButton';
import { ProductListing, api } from '@/lib/api';

export const metadata: Metadata = { title: 'Shop' };
export const revalidate = 60;

export default async function Shop({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  let products: ProductListing[] = [];
  try {
    products = await api<ProductListing[]>(`/listings${q ? `?q=${encodeURIComponent(q)}` : ''}`, { revalidate: 60 });
  } catch {
    products = [];
  }

  return (
    <>
      <h1>Shop</h1>
      <p className="muted">Qurans, books, prayer essentials and gifts from verified scholars and sellers.</p>
      <form className="search" action="/shop">
        <input name="q" defaultValue={q ?? ''} placeholder="Search products" />
        <button type="submit">Search</button>
      </form>
      {products.length === 0 ? (
        <p className="muted">No products found.</p>
      ) : (
        <div className="grid">
          {products.map((p) => (
            <div key={p.id} className="card product">
              <span className="badge">{p.type === 'DIGITAL' ? 'Digital' : 'Product'}</span>
              <h3>{p.title}</h3>
              {p.description && <p className="muted">{p.description}</p>}
              <p className="muted" style={{ fontSize: 13 }}>
                Sold by <Link href={`/s/${p.store.slug}`}>{p.store.name}</Link>
              </p>
              <p className="price">{formatINR(p.pricePaise)}</p>
              {p.type === 'PHYSICAL' && p.stock === 0 ? (
                <p className="muted">Out of stock</p>
              ) : (
                <AddToCartButton
                  line={{
                    listingId: p.id,
                    title: p.title,
                    pricePaise: p.pricePaise,
                    storeName: p.store.name,
                    type: p.type as 'DIGITAL' | 'PHYSICAL',
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
