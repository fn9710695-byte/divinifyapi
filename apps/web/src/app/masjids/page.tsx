import type { Metadata } from 'next';
import Link from 'next/link';
import { MasjidCard } from '@/components/MasjidCard';
import { MASJIDS } from '@/lib/masjids';

export const metadata: Metadata = { title: 'Masjids in Bengaluru' };

export default function Masjids() {
  return (
    <>
      <div className="eyebrow">Our partner masjids</div>
      <h1>Masjids in Bengaluru</h1>
      <p className="muted">
        Find your local masjid and get directions. Daily prayer times for Bengaluru are on the{' '}
        <Link href="/?city=bengaluru">prayer times page</Link>; jamaat times can differ slightly at each masjid.
      </p>
      <div className="grid masjid-grid">
        {MASJIDS.map((m) => (
          <MasjidCard key={m.slug} masjid={m} />
        ))}
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 24 }}>
        Run a masjid committee? <Link href="/dashboard">Contact us</Link> to add your masjid, photos, jamaat times and
        announcements.
      </p>
    </>
  );
}
