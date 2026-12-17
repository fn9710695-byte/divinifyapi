import { Injectable } from '@nestjs/common';
import { PrayerMethod, School } from '@divinifyy/shared';
import { CalculationMethod, CalculationParameters, Coordinates, Madhab, PrayerTimes, Qibla } from 'adhan';

const METHODS: Record<PrayerMethod, () => CalculationParameters> = {
  MUSLIM_WORLD_LEAGUE: () => CalculationMethod.MuslimWorldLeague(),
  KARACHI: () => CalculationMethod.Karachi(),
  NORTH_AMERICA: () => CalculationMethod.NorthAmerica(),
  UMM_AL_QURA: () => CalculationMethod.UmmAlQura(),
  EGYPTIAN: () => CalculationMethod.Egyptian(),
};

export interface PrayerQuery {
  latitude: number;
  longitude: number;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  timeZone: string;
  method: PrayerMethod;
  school?: School;
}

/**
 * Prayer times and Qibla. Stateless and pure, so responses can be cached at
 * the CDN by (rounded location, date, method, school).
 *
 * Hijri dates follow the Umm al-Qura calendar as a default; in India the
 * dates of Ramadan and Eid depend on local moon sighting, and must be
 * overridden from hilal committee announcements (not yet built).
 */
@Injectable()
export class PrayerService {
  times(q: PrayerQuery) {
    const [y, m, d] = q.date.split('-').map(Number);
    if (!y || !m || !d) throw new Error('date must be YYYY-MM-DD');

    const params = METHODS[q.method]();
    // Asr: Hanafi uses twice the shadow length; the other schools use once.
    params.madhab = q.school === 'HANAFI' ? Madhab.Hanafi : Madhab.Shafi;

    // adhan reads the calendar date from the Date's local fields.
    const pt = new PrayerTimes(new Coordinates(q.latitude, q.longitude), new Date(y, m - 1, d), params);

    const fmt = (t: Date) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: q.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(t);

    const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: q.timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(pt.dhuhr);

    return {
      date: q.date,
      timeZone: q.timeZone,
      method: q.method,
      asrSchool: q.school === 'HANAFI' ? 'HANAFI' : 'STANDARD',
      hijri: { calendar: 'umalqura', text: hijri, moonSightingOverride: false },
      times: {
        fajr: fmt(pt.fajr),
        sunrise: fmt(pt.sunrise),
        dhuhr: fmt(pt.dhuhr),
        asr: fmt(pt.asr),
        maghrib: fmt(pt.maghrib),
        isha: fmt(pt.isha),
      },
      // The five daily prayers, in order. Sunrise is not a prayer; it marks
      // the end of Fajr time and is returned separately.
      prayers: (
        [
          ['fajr', 'Fajr', pt.fajr],
          ['dhuhr', 'Dhuhr', pt.dhuhr],
          ['asr', 'Asr', pt.asr],
          ['maghrib', 'Maghrib', pt.maghrib],
          ['isha', 'Isha', pt.isha],
        ] as const
      ).map(([key, name, t]) => ({ key, name, time: fmt(t), at: t.toISOString() })),
      sunrise: fmt(pt.sunrise),
      // Sehri ends at Fajr; iftar is at Maghrib.
      ramadan: { sehriEnds: fmt(pt.fajr), iftar: fmt(pt.maghrib) },
      utc: {
        fajr: pt.fajr.toISOString(),
        sunrise: pt.sunrise.toISOString(),
        dhuhr: pt.dhuhr.toISOString(),
        asr: pt.asr.toISOString(),
        maghrib: pt.maghrib.toISOString(),
        isha: pt.isha.toISOString(),
      },
    };
  }

  /** A month's timetable: the five prayers and sunrise for every day. */
  month(q: Omit<PrayerQuery, 'date'> & { month: string }) {
    const [y, m] = q.month.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) throw new Error('month must be YYYY-MM');
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      month: q.month,
      timeZone: q.timeZone,
      method: q.method,
      asrSchool: q.school === 'HANAFI' ? 'HANAFI' : 'STANDARD',
      days: Array.from({ length: days }, (_, i) => {
        const date = `${q.month}-${String(i + 1).padStart(2, '0')}`;
        const t = this.times({ ...q, date });
        return { date, hijri: t.hijri.text, sunrise: t.sunrise, ...Object.fromEntries(t.prayers.map((p) => [p.key, p.time])) };
      }),
    };
  }

  /** Qibla bearing in degrees clockwise from true north. */
  qibla(latitude: number, longitude: number) {
    return { bearing: Math.round(Qibla(new Coordinates(latitude, longitude)) * 100) / 100 };
  }
}
