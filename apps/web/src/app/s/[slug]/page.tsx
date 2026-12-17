import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatINR } from '@divinifyy/shared';
import { ApiError, Storefront, api } from '@/lib/api';

export const revalidate = 120;

async function load(slug: string): Promise<Storefront> {
  try {
    return await api<Storefront>(`/storefronts/${encodeURIComponent(slug)}`, { revalidate: 120 });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const store = await load((await params).slug);
  return { title: store.name, description: store.tagline ?? undefined };
}

const TYPE_LABELS: Record<string, string> = {
  SERVICE: 'Service',
  CONSULTATION: 'Consultation',
  CLASS: 'Class',
  DIGITAL: 'Digital',
  PHYSICAL: 'Product',
};

/** A scholar's public storefront: divinifyy.com/s/<slug> */
export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await load((await params).slug);
  const s = store.scholar;

  return (
    <>
      <h1>
        {store.name} {s.verified && <span className="badge">Verified</span>}
      </h1>
      {store.tagline && <p>{store.tagline}</p>}
      <p className="muted">
        {s.roles.map((r) => r.toLowerCase()).join(', ')} · {s.city} · {s.languages.join(', ')} · {store.followers}{' '}
        followers
      </p>
      {store.about && <p>{store.about}</p>}

      <h2>What {s.displayName} offers</h2>
      {store.listings.length === 0 ? (
        <p className="muted">Nothing listed yet.</p>
      ) : (
        <div className="grid">
          {store.listings.map((l) => (
            <div key={l.id} className="card">
              <span className="badge">{TYPE_LABELS[l.type]}</span>
              <h3 style={{ margin: '8px 0 4px' }}>{l.title}</h3>
              {l.description && <p className="muted">{l.description}</p>}
              <p>
                <span className="price">{formatINR(l.pricePaise)}</span>
                {l.durationMinutes ? <span className="muted"> · {l.durationMinutes} min</span> : null}
              </p>
              <p className="muted" style={{ fontSize: 13 }}>Book or buy in the Divinifyy app.</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
