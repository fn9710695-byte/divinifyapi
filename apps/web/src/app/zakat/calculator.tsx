'use client';

import { useState } from 'react';
import { formatINR, rupeesToPaise } from '@divinifyy/shared';
import { API_URL } from '@/lib/api';

interface Result {
  meetsNisab: boolean;
  zakatDue: number;
  zakatableWealth: number;
  nisabValue: number;
  nisabBasis: 'GOLD' | 'SILVER';
  rulesVersion: string;
}

const MONEY_FIELDS = [
  ['cash', 'Cash and bank balances (₹)'],
  ['investments', 'Shares and funds (₹)'],
  ['businessInventory', 'Business stock for sale (₹)'],
  ['receivables', 'Money owed to you (₹)'],
  ['otherAssets', 'Other zakatable assets (₹)'],
  ['debtsDueNow', 'Debts and bills due now (₹)'],
] as const;

export function ZakatCalculator() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [basis, setBasis] = useState<'SILVER' | 'GOLD'>('SILVER');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const num = (k: string) => Math.max(0, Number(values[k] || 0));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`${API_URL}/giving/zakat/calculate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nisabBasis: basis,
          assets: {
            cash: rupeesToPaise(num('cash')),
            goldGrams: num('goldGrams'),
            silverGrams: num('silverGrams'),
            investments: rupeesToPaise(num('investments')),
            businessInventory: rupeesToPaise(num('businessInventory')),
            receivables: rupeesToPaise(num('receivables')),
            otherAssets: rupeesToPaise(num('otherAssets')),
          },
          liabilities: { debtsDueNow: rupeesToPaise(num('debtsDueNow')) },
        }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? 'Calculation failed');
      setResult(await res.json());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="card">
      <form className="zakat" onSubmit={submit}>
        {MONEY_FIELDS.slice(0, 5).map(([k, label]) => (
          <label key={k}>
            {label}
            <input inputMode="decimal" value={values[k] ?? ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
          </label>
        ))}
        <label>
          Gold (grams)
          <input inputMode="decimal" value={values.goldGrams ?? ''} onChange={(e) => setValues({ ...values, goldGrams: e.target.value })} />
        </label>
        <label>
          Silver (grams)
          <input inputMode="decimal" value={values.silverGrams ?? ''} onChange={(e) => setValues({ ...values, silverGrams: e.target.value })} />
        </label>
        <label>
          {MONEY_FIELDS[5][1]}
          <input inputMode="decimal" value={values.debtsDueNow ?? ''} onChange={(e) => setValues({ ...values, debtsDueNow: e.target.value })} />
        </label>
        <label>
          Nisab based on
          <select value={basis} onChange={(e) => setBasis(e.target.value as 'SILVER' | 'GOLD')}>
            <option value="SILVER">Silver (612.36 g)</option>
            <option value="GOLD">Gold (87.48 g)</option>
          </select>
        </label>
        <div style={{ alignSelf: 'end' }}>
          <button type="submit">Calculate</button>
        </div>
      </form>

      {error && <p style={{ color: '#a32d2d' }}>{error}</p>}
      {result && (
        <div className="result">
          {result.meetsNisab ? (
            <h2>Zakat due: {formatINR(result.zakatDue)}</h2>
          ) : (
            <h2>No Zakat is due</h2>
          )}
          <p className="muted">
            Zakatable wealth {formatINR(result.zakatableWealth)} · nisab ({result.nisabBasis.toLowerCase()}){' '}
            {formatINR(result.nisabValue)} · rules {result.rulesVersion}
          </p>
        </div>
      )}
    </div>
  );
}
