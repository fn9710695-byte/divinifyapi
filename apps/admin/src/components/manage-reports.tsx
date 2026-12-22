'use client';

import { useCallback, useEffect, useState } from 'react';
import { call, download, indiaDate, rupees } from '@/lib/client';
import type { Notify } from './sections';

interface Day { day: string; orders: number; ordersPaise: number; bookings: number; bookingsPaise: number }
interface Report {
  from: string;
  to: string;
  totals: { revenuePaise: number; orders: number; ordersPaise: number; bookings: number; bookingsPaise: number; refunds: number; refundsPaise: number; newUsers: number };
  days: Day[];
  topProducts: { title: string; units: number; paise: number }[];
}

const PRESETS: [string, number][] = [['Last 7 days', 6], ['Last 30 days', 29], ['Last 90 days', 89]];
const short = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const compact = (paise: number) => {
  const r = paise / 100;
  return r >= 1e7 ? `₹${(r / 1e7).toFixed(1)}Cr` : r >= 1e5 ? `₹${(r / 1e5).toFixed(1)}L` : r >= 1e3 ? `₹${(r / 1e3).toFixed(1)}k` : `₹${Math.round(r)}`;
};

/** Daily takings, products and bookings stacked, India time. */
function RevenueChart({ days }: { days: Day[] }) {
  const W = 960, H = 240, left = 56, bottom = 28, top = 12;
  const max = Math.max(1, ...days.map((d) => d.ordersPaise + d.bookingsPaise));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const yMax = Math.ceil(max / nice) * nice;
  const slot = (W - left - 8) / days.length;
  const bar = Math.max(1, Math.min(28, slot * 0.7));
  const y = (v: number) => H - bottom - (v / yMax) * (H - bottom - top);
  const ticks = [0, yMax / 2, yMax];
  const labelEvery = Math.max(1, Math.ceil(days.length / 8));
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily revenue from products and bookings">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#e4e2d8" />
          <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#5d6a64">{compact(t)}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = left + i * slot + (slot - bar) / 2;
        const o = d.ordersPaise, b = d.bookingsPaise;
        return (
          <g key={d.day}>
            <title>{`${short(d.day)}: products ${rupees(o)} (${d.orders}), bookings ${rupees(b)} (${d.bookings})`}</title>
            {o > 0 && <rect x={x} y={y(o)} width={bar} height={y(0) - y(o)} fill="#0f6e56" rx="2" />}
            {b > 0 && <rect x={x} y={y(o + b)} width={bar} height={y(o) - y(o + b)} fill="#c9a24c" rx="2" />}
            {i % labelEvery === 0 && <text x={x + bar / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="#5d6a64">{short(d.day)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function Reports({ notify }: { notify: Notify }) {
  const [from, setFrom] = useState(indiaDate(29));
  const [to, setTo] = useState(indiaDate());
  const [data, setData] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await call<Report>(`/admin/manage/reports?from=${from}&to=${to}`));
    } catch (err) {
      notify((err as Error).message, true);
    }
  }, [from, to, notify]);
  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sales & reports</h1>
          <p className="muted">Paid orders and bookings, by day (India time). Refunded orders are counted separately.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await download(`/admin/manage/reports/orders.csv?from=${from}&to=${to}`, `divinifyy-orders-${from}-to-${to}.csv`);
            } catch (err) {
              notify((err as Error).message, true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Preparing…' : 'Download orders (CSV)'}
        </button>
      </div>
      <div className="toolbar">
        {PRESETS.map(([label, back]) => (
          <button key={label} type="button" className={`chip ${from === indiaDate(back) && to === indiaDate() ? 'active' : ''}`} onClick={() => { setFrom(indiaDate(back)); setTo(indiaDate()); }}>{label}</button>
        ))}
        <label className="check">From <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} style={{ width: 'auto' }} /></label>
        <label className="check">To <input type="date" value={to} min={from} max={indiaDate()} onChange={(e) => e.target.value && setTo(e.target.value)} style={{ width: 'auto' }} /></label>
      </div>
      {!data || !t ? <p className="muted">Loading…</p> : (
        <>
          <div className="stats">
            <div className="card kpi"><span className="muted small">Revenue</span><b>{rupees(t.revenuePaise)}</b></div>
            <div className="card kpi"><span className="muted small">Product orders</span><b>{t.orders}</b><span className="muted small">{rupees(t.ordersPaise)}</span></div>
            <div className="card kpi"><span className="muted small">Bookings</span><b>{t.bookings}</b><span className="muted small">{rupees(t.bookingsPaise)}</span></div>
            <div className="card kpi"><span className="muted small">Refunded orders</span><b>{t.refunds}</b><span className="muted small">{rupees(t.refundsPaise)}</span></div>
            <div className="card kpi"><span className="muted small">New users</span><b>{t.newUsers}</b></div>
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3>Revenue by day</h3>
            <RevenueChart days={data.days} />
            <div className="legend"><span><i style={{ background: '#0f6e56' }} />Products</span><span><i style={{ background: '#c9a24c' }} />Bookings</span></div>
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3>Best-selling products</h3>
            {!data.topProducts.length ? <p className="muted" style={{ marginTop: 8 }}>No paid orders in this period.</p> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>Product</th><th className="num">Sold</th><th className="num">Revenue</th></tr></thead>
                <tbody>
                  {data.topProducts.map((p) => (
                    <tr key={p.title}><td>{p.title}</td><td className="num">{p.units}</td><td className="num">{rupees(p.paise)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
