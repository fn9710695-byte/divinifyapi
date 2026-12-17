'use client';

import { useEffect, useState } from 'react';

export interface Prayer {
  key: string;
  name: string;
  time: string;
  at: string;
}

function untilText(ms: number) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

/**
 * The five daily prayers, with the next one highlighted and a live countdown.
 * After Isha, the next prayer is tomorrow's Fajr (shown from tomorrowFajr).
 */
export function PrayerBoard({ prayers, sunrise, tomorrowFajr }: { prayers: Prayer[]; sunrise: string; tomorrowFajr?: Prayer }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const upcoming =
    now === null ? undefined : prayers.find((p) => Date.parse(p.at) > now) ?? tomorrowFajr;

  return (
    <>
      {upcoming && now !== null && (
        <div className="next-prayer">
          Next: <strong>{upcoming.name}</strong> at {upcoming.time}
          <span className="muted"> · in {untilText(Date.parse(upcoming.at) - now)}</span>
        </div>
      )}
      <div className="prayer-grid">
        {prayers.map((p) => (
          <div key={p.key} className={`prayer ${upcoming?.key === p.key && upcoming.at === p.at ? 'next' : ''}`}>
            <div className="name">{p.name}</div>
            <div className="time">{p.time}</div>
          </div>
        ))}
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Sunrise {sunrise} (end of Fajr time)</p>
    </>
  );
}
