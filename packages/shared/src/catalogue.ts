/**
 * Shop categories and class options, shared by the API, website and apps.
 * `art` names the original illustration and 3D model used for the category.
 */

export const PRODUCT_CATEGORIES = [
  { key: 'QURANS_GIFT_SETS', label: 'Qurans & gift sets', art: 'quran' },
  { key: 'REHAL_STANDS', label: 'Rehal stands & Quran boxes', art: 'rehal' },
  { key: 'PRAYER_MATS', label: 'Prayer mats', art: 'mat' },
  { key: 'TASBIH', label: 'Tasbih & prayer beads', art: 'tasbih' },
  { key: 'CAPS', label: 'Kufi & namaz caps', art: 'cap' },
  { key: 'AUDIO_STUDY', label: 'Quran speakers & read pens', art: 'speaker' },
  { key: 'WOMENS_WEAR', label: "Women's modest wear", art: 'abaya' },
  { key: 'MENS_WEAR', label: "Men's wear", art: 'thobe' },
  { key: 'FRAGRANCE_CARE', label: 'Attar, bakhoor & personal care', art: 'attar' },
  { key: 'HOME_DECOR', label: 'Calligraphy & home décor', art: 'frame' },
  { key: 'AZAN_CLOCKS', label: 'Azan clocks & watches', art: 'clock' },
  { key: 'DATES_FOODS', label: 'Dates & foods', art: 'dates' },
  { key: 'HAMPERS', label: 'Gift hampers & favours', art: 'hamper' },
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]['key'];
export type ArtKey = (typeof PRODUCT_CATEGORIES)[number]['art'] | 'class' | 'service' | 'mosque';
export const PRODUCT_CATEGORY_KEYS = PRODUCT_CATEGORIES.map((c) => c.key) as ProductCategory[];

export function categoryLabel(key?: string | null): string {
  return PRODUCT_CATEGORIES.find((c) => c.key === key)?.label ?? 'Other';
}

export function artFor(category?: string | null, type?: string): ArtKey {
  if (type === 'CLASS') return 'class';
  if (type === 'SERVICE' || type === 'CONSULTATION') return 'service';
  return PRODUCT_CATEGORIES.find((c) => c.key === category)?.art ?? 'hamper';
}

// ---------- Classes ----------

/** 0 = Sunday … 6 = Saturday */
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const CLASS_LEVELS = ['KIDS', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export const CLASS_MODES = ['ONLINE', 'IN_PERSON'] as const;
export const CLASS_SUBJECTS = [
  'NOORANI_QAIDA',
  'TAJWEED',
  'HIFZ',
  'ARABIC',
  'FIQH',
  'SEERAH',
  'URDU',
] as const;

export type ClassLevel = (typeof CLASS_LEVELS)[number];
export type ClassMode = (typeof CLASS_MODES)[number];
export type ClassSubject = (typeof CLASS_SUBJECTS)[number];

export interface ClassSchedule {
  subject: ClassSubject;
  /** Days the class meets, 0 = Sunday … 6 = Saturday */
  days: number[];
  /** Local start time, HH:MM (24-hour) */
  startTime: string;
  timeZone: string;
  level: ClassLevel;
  mode: ClassMode;
  teacherGender: 'FEMALE' | 'MALE';
  /** Who the class is for */
  audience: 'KIDS' | 'SISTERS' | 'BROTHERS' | 'ALL';
}

export const SUBJECT_LABELS: Record<ClassSubject, string> = {
  NOORANI_QAIDA: 'Noorani Qaida',
  TAJWEED: 'Quran with tajweed',
  HIFZ: 'Hifz (memorisation)',
  ARABIC: 'Arabic',
  FIQH: 'Fiqh',
  SEERAH: 'Seerah',
  URDU: 'Urdu',
};

/** "Mon, Wed, Fri · 17:00–17:45" */
export function scheduleText(s: ClassSchedule, durationMinutes?: number | null): string {
  const days = [...s.days].sort((a, b) => a - b);
  const dayText =
    days.length === 7 ? 'Daily' : days.join(',') === '1,2,3,4,5' ? 'Mon–Fri' : days.map((d) => WEEKDAYS[d]).join(', ');
  if (!durationMinutes) return `${dayText} · ${s.startTime}`;
  const [h, m] = s.startTime.split(':').map(Number);
  const end = h * 60 + m + durationMinutes;
  const endText = `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  return `${dayText} · ${s.startTime}–${endText}`;
}

export function validateSchedule(s: ClassSchedule): string | null {
  if (!s.days?.length || s.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return 'Pick at least one day';
  if (new Set(s.days).size !== s.days.length) return 'Each day may appear once';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.startTime)) return 'Start time must be HH:MM (24-hour)';
  return null;
}
