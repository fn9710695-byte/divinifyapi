'use client';

import { useEffect, useState } from 'react';
import type { Prayer } from './PrayerBoard';

export function NextPrayerChip({ prayers, tomorrowFajr, city }: { prayers: Prayer[]; tomorrowFajr?: Prayer; city: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return null;
  const next = prayers.find((p) => Date.parse(p.at) > now) ?? tomorrowFajr;
  if (!next) return null;
  const mins = Math.max(0, Math.round((Date.parse(next.at) - now) / 60000));
  const until = mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
  return (
    <div className="next-chip">
      <span aria-hidden>☾</span> Next in {city}: <strong>{next.name}</strong> at {next.time} · in {until}
    </div>
  );
}
