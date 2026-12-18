import { ProductArt } from '@/components/three/ProductArt';
import { Masjid, mapsLink } from '@/lib/masjids';

/** A partner masjid: their photo if we have one, otherwise a 3D illustration. */
export function MasjidCard({ masjid: m }: { masjid: Masjid }) {
  return (
    <div className="card masjid-card tilt">
      <div className="masjid-photo">
        {m.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.photo} alt={`${m.name}, ${m.area}`} loading="lazy" />
        ) : (
          <>
            <ProductArt art="mosque" className="masjid-art" />
            <span className="photo-note">Illustration · photo coming soon</span>
          </>
        )}
      </div>
      <div className="body">
        <h3>{m.name}</h3>
        <p className="muted" style={{ margin: 0 }}>{m.address ?? m.area}</p>
        {m.languages && <p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>Bayan in {m.languages}</p>}
        {m.photoCredit && <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>Photo: {m.photoCredit}</p>}
        <div className="row">
          <a className="btn small" href={mapsLink(m)} target="_blank" rel="noopener noreferrer">Directions</a>
        </div>
      </div>
    </div>
  );
}
