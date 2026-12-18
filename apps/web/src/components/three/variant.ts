/**
 * Per-product look: colours and details picked from the product's name, so
 * each item in a category looks different (a velvet Quran is maroon, a
 * crystal tasbih is glass, a children's mat is bright, and so on).
 */
export interface Variant {
  primary: string;
  secondary: string;
  glass?: boolean;
  small?: boolean;
  count?: number;
  /** A different shape within the category */
  shape?: 'sticks' | 'bar' | 'counter';
}

const PALETTES = [
  ['#7a1f2b', '#d8b15a'], // maroon & gold
  ['#0d4a3a', '#d8b15a'], // emerald & gold
  ['#1f3a68', '#d9c27a'], // navy & gold
  ['#5b2a6e', '#e2c27a'], // plum & gold
  ['#7c4a1e', '#efd9a0'], // walnut & cream
  ['#2d2d33', '#c9a24c'], // charcoal & gold
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
}

export function variantFor(title: string): Variant {
  const t = title.toLowerCase();
  const [primary, secondary] = PALETTES[hash(t) % PALETTES.length];
  const v: Variant = { primary, secondary };
  if (t.includes('velvet')) Object.assign(v, { primary: '#6e1424' });
  if (t.includes('bridal') || t.includes('nikah')) Object.assign(v, { primary: '#8c1c2c', secondary: '#f0d48c' });
  if (t.includes('translation')) Object.assign(v, { primary: '#1f3a68' });
  if (t.includes('crystal')) Object.assign(v, { primary: '#bfe3f2', glass: true, count: 33 });
  if (t.includes('99')) Object.assign(v, { primary: '#6b3f22', count: 99 });
  if (t.includes('digital') && t.includes('tasbih')) Object.assign(v, { primary: '#2d2d33', shape: 'counter' });
  if (t.includes('children') || t.includes('kids')) Object.assign(v, { primary: '#2f8f83', secondary: '#f3c24b', small: true });
  if (t.includes('travel')) Object.assign(v, { primary: '#1f5a49', small: true });
  if (t.includes('woven') || t.includes('classic')) Object.assign(v, { primary: '#8a2f1f' });
  if (t.includes('cotton')) Object.assign(v, { primary: '#f4f1ea', secondary: '#e8e2d2' });
  if (t.includes('embroidered')) Object.assign(v, { secondary: '#d4ae5c' });
  if (t.includes('kaftan')) Object.assign(v, { primary: '#3d5a6e', secondary: '#d4ae5c' });
  if (t.includes('jilbab') || t.includes('off-white')) Object.assign(v, { primary: '#ece6da' });
  if (t.includes('hijab')) Object.assign(v, { primary: '#9a6b7a' });
  if (t.includes('black') || t.includes('abaya')) Object.assign(v, { primary: '#1b1b22' });
  if (t.includes('white') || t.includes('thobe')) Object.assign(v, { primary: '#f1efe8' });
  if (t.includes('kurta')) Object.assign(v, { primary: '#d9cdb4' });
  if (t.includes('oud')) Object.assign(v, { primary: '#7a3f1d', glass: true });
  if (t.includes('bakhoor')) Object.assign(v, { primary: '#5a2e1a' });
  if (t.includes('soap')) Object.assign(v, { primary: '#2c2a26', shape: 'bar' });
  if (t.includes('miswak')) Object.assign(v, { primary: '#a8875a', shape: 'sticks' });
  if (t.includes('ajwa') || t.includes('safawi')) Object.assign(v, { primary: '#2a140c' });
  if (t.includes('medjool')) Object.assign(v, { primary: '#6b3a1e' });
  if (t.includes('mabroom')) Object.assign(v, { primary: '#5a2e1a' });
  if (t.includes('talbina')) Object.assign(v, { primary: '#d6c08e' });
  if (t.includes('ramadan')) Object.assign(v, { primary: '#1f3a68' });
  if (t.includes('aqiqah')) Object.assign(v, { primary: '#e6c7cf' });
  if (t.includes('hajj') || t.includes('umrah')) Object.assign(v, { primary: '#f1efe8' });
  if (t.includes('lamp')) Object.assign(v, { primary: '#f3ead6', glass: true });
  if (t.includes('pen')) Object.assign(v, { small: true });
  if (t.includes('watch')) Object.assign(v, { small: true, primary: '#1c2b27' });
  if (t.includes('metal')) Object.assign(v, { primary: '#2d2d33' });
  return v;
}
