import type { Metadata } from 'next';
import { ZakatCalculator } from './calculator';

export const metadata: Metadata = { title: 'Zakat calculator' };

export default function ZakatPage() {
  return (
    <>
      <h1>Zakat calculator</h1>
      <p className="muted">
        Enter what you own today. Zakat is 2.5% of your zakatable wealth if it reaches the nisab. The method is
        approved by our Shariah advisory board; ask a scholar if your situation is unusual.
      </p>
      <ZakatCalculator />
    </>
  );
}
