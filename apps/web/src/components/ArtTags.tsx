import { formatINR } from '@divinifyy/shared';

/**
 * Small labels laid over a product picture. Only facts we know: price,
 * low stock, digital delivery, gift-ready categories. No made-up claims.
 */
export function ArtTags({
  pricePaise,
  stock,
  type,
  category,
  title,
}: {
  pricePaise: number;
  stock: number | null;
  type: string;
  category?: string | null;
  title: string;
}) {
  const t = title.toLowerCase();
  const tags: { text: string; tone: 'gold' | 'green' | 'red' }[] = [];
  if (type === 'PHYSICAL' && stock !== null && stock > 0 && stock < 10) tags.push({ text: `Only ${stock} left`, tone: 'red' });
  if (type === 'PHYSICAL' && stock === 0) tags.push({ text: 'Out of stock', tone: 'red' });
  if (type === 'DIGITAL') tags.push({ text: 'Instant download', tone: 'green' });
  if (category === 'HAMPERS' || t.includes('gift') || t.includes('bridal')) tags.push({ text: 'Gift-ready', tone: 'gold' });
  if (t.includes('madinah')) tags.push({ text: 'From Madinah', tone: 'green' });
  if (t.includes('alcohol-free') || (category === 'FRAGRANCE_CARE' && t.includes('attar'))) tags.push({ text: 'Alcohol-free', tone: 'green' });
  if (t.includes('compass')) tags.push({ text: 'Qibla compass', tone: 'green' });
  if (t.includes('handmade') || t.includes('hand-carved')) tags.push({ text: 'Handmade', tone: 'gold' });
  return (
    <>
      <div className="art-tags">
        {tags.slice(0, 2).map((x) => (
          <span key={x.text} className={`art-tag ${x.tone}`}>{x.text}</span>
        ))}
      </div>
      <span className="art-price">{formatINR(pricePaise)}</span>
    </>
  );
}
