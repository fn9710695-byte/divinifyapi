import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SUBJECT_LABELS, artFor, categoryLabel, formatINR, scheduleText } from '@divinifyy/shared';
import { AddToCartButton } from '@/components/AddToCartButton';
import { ProductViewer } from '@/components/three/ProductArt';
import { ApiError, ProductListing, api } from '@/lib/api';
import { ShopItem, fallbackById } from '@/lib/fallback';

export const revalidate = 60;

async function load(id: string): Promise<ShopItem> {
  if (id.startsWith('starter-')) return fallbackById(id) ?? notFound();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  try {
    return await api<ProductListing>(`/listings/${id}`, { revalidate: 60 });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await load((await params).id);
  return { title: p.title, description: p.description ?? undefined };
}

const AUDIENCE: Record<string, string> = { KIDS: 'Children', SISTERS: 'Sisters', BROTHERS: 'Brothers', ALL: 'Everyone' };
const LEVEL: Record<string, string> = { KIDS: 'Kids', BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await load((await params).id);
  const isClass = p.type === 'CLASS';
  const s = p.classSchedule;
  const buyable = p.type === 'PHYSICAL' || p.type === 'DIGITAL' || isClass;

  return (
    <>
      <p className="muted" style={{ fontSize: 14 }}>
        <Link href={isClass ? '/classes' : '/shop'}>{isClass ? 'Classes' : 'Shop'}</Link>
        {!isClass && p.category && (
          <>
            {' / '}
            <Link href={`/shop?category=${p.category}`}>{categoryLabel(p.category)}</Link>
          </>
        )}
      </p>
      <div className="product-page">
        <div className="viewer-wrap">
          <ProductViewer art={artFor(p.category, p.type)} title={p.title} />
          <p className="muted" style={{ textAlign: 'center', fontSize: 13, margin: '0 0 12px' }}>
            Drag to turn · scroll or pinch to zoom · 3D illustration
          </p>
        </div>
        <div>
          <span className="badge gold">{isClass && s ? SUBJECT_LABELS[s.subject] : categoryLabel(p.category)}</span>
          <h1>{p.title}</h1>
          <p className="price" style={{ fontSize: 26 }}>
            {formatINR(p.pricePaise)}
            {isClass && <span className="muted" style={{ fontSize: 16, fontWeight: 400 }}> / month</span>}
          </p>
          {p.description && <p style={{ lineHeight: 1.6 }}>{p.description}</p>}

          {isClass && s && (
            <div className="card" style={{ margin: '16px 0' }}>
              <strong>Timings</strong>
              <p style={{ margin: '6px 0 10px', fontSize: 18 }}>{scheduleText(s, p.durationMinutes)} (India time)</p>
              <div className="chips">
                <span className="badge">{s.mode === 'ONLINE' ? 'Online' : 'In person'}</span>
                <span className="badge">{LEVEL[s.level]}</span>
                <span className="badge">For {AUDIENCE[s.audience]}</span>
                <span className="badge">{s.teacherGender === 'FEMALE' ? 'Female teacher' : 'Male teacher'}</span>
                {p.stock !== null && <span className="badge gold">{p.stock} seats left</span>}
              </div>
            </div>
          )}

          <p className="muted">
            {isClass ? 'Taught by' : 'Sold by'} <Link href={`/s/${p.store.slug}`}>{p.store.name}</Link>
          </p>
          {p.type === 'PHYSICAL' && p.stock !== null && p.stock > 0 && p.stock < 10 && (
            <p style={{ color: '#a35b00' }}>Only {p.stock} left</p>
          )}

          {p.preview ? (
            <p className="notice">{isClass ? 'Enrolment' : 'Online ordering'} opens soon.</p>
          ) : buyable && (p.stock === null || p.stock > 0) ? (
            <AddToCartButton
              label={isClass ? 'Enrol (first month)' : 'Add to cart'}
              line={{ listingId: p.id, title: p.title, pricePaise: p.pricePaise, storeName: p.store.name, type: p.type as 'DIGITAL' | 'PHYSICAL' | 'CLASS' }}
            />
          ) : buyable ? (
            <p className="muted">{isClass ? 'This class is full.' : 'Out of stock.'}</p>
          ) : (
            <p className="muted">Book this service in the Divinifyy app.</p>
          )}
          {isClass && (
            <p className="muted" style={{ fontSize: 13 }}>
              Add more months in your cart to pay ahead. Your seat is reserved when you pay.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
