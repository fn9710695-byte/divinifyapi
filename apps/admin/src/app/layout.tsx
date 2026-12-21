import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Divinifyy Admin',
  description: 'Approvals and operations for Divinifyy',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
