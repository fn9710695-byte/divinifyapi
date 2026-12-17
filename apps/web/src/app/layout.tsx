import type { Metadata } from 'next';
import Link from 'next/link';
import { CartLink } from '@/components/CartLink';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Divinifyy', template: '%s · Divinifyy' },
  description: 'Verified imams, scholars and teachers. Prayer times, Zakat and Islamic services.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            Divinifyy
          </Link>
          <nav>
            <Link href="/">Prayer times</Link>
            <Link href="/timetable">Timetable</Link>
            <Link href="/shop">Shop</Link>
            <Link href="/scholars">Scholars</Link>
            <Link href="/zakat">Zakat</Link>
            <CartLink />
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          Divinifyy · Bengaluru, India · support@divinifyy.com · <Link href="/dashboard">Sell on Divinifyy</Link> ·{' '}
          <Link href="/admin">Admin</Link>
        </footer>
      </body>
    </html>
  );
}
