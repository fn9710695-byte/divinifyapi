import type { Metadata } from 'next';
import Link from 'next/link';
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
            <Link href="/scholars">Scholars</Link>
            <Link href="/zakat">Zakat calculator</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          Divinifyy · Bengaluru, India · support@divinifyy.com
        </footer>
      </body>
    </html>
  );
}
