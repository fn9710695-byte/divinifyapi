import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { CartLink } from '@/components/CartLink';
import { ThreeRoot } from '@/components/three/ThreeRoot';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Divinifyy', template: '%s · Divinifyy' },
  description: 'Prayer times, Quran classes, verified imams and hafiz, Islamic essentials and Zakat, for Muslim families in India.',
};

export const viewport: Viewport = { themeColor: '#06261d' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ThreeRoot>
          <header className="site-header">
            <Link href="/" className="brand">
              <span className="brand-star" aria-hidden>✦</span> Divinifyy
            </Link>
            <nav>
              <Link href="/">Prayer</Link>
              <Link href="/timetable">Timetable</Link>
              <Link href="/classes">Classes</Link>
              <Link href="/masjids">Masjids</Link>
              <Link href="/shop">Shop</Link>
              <Link href="/scholars">Scholars</Link>
              <Link href="/zakat">Zakat</Link>
              <CartLink />
            </nav>
          </header>
          <main>{children}</main>
          <footer className="site-footer">
            <div>
              <strong>Divinifyy</strong> · Bengaluru, India · support@divinifyy.com
            </div>
            <div>
              <Link href="/dashboard">Sell or teach on Divinifyy</Link> · <Link href="/admin">Admin</Link>
            </div>
          </footer>
        </ThreeRoot>
      </body>
    </html>
  );
}
