/**
 * Partner masjids shown on the website.
 *
 * Photos: put the file in apps/web/public/masjids/ and set `photo` to its
 * path (e.g. '/masjids/masjid-e-rizwan.jpg'). Only use photos you took or
 * have written permission to use, and fill in `photoCredit`. Until a photo
 * is added, the site shows a 3D masjid illustration instead.
 */
export interface Masjid {
  slug: string;
  name: string;
  area: string;
  address: string | null;
  languages?: string;
  photo: string | null;
  photoCredit?: string;
  /** Text for the Google Maps search link */
  mapsQuery: string;
}

export const MASJIDS: Masjid[] = [
  {
    slug: 'masjid-e-rizwan',
    name: 'Masjid-e-Rizwan',
    area: 'J P Nagar 5th Phase, Bengaluru',
    address: 'Gaffur Layout, 22nd Main Road Extended, Nagaraja Garden, J P Nagar Phase 5, Bengaluru, Karnataka 560078',
    languages: 'Urdu, Hindi, Kannada',
    photo: null,
    mapsQuery: 'Masjid-e-Rizwan, 22nd Main Road, J P Nagar Phase 5, Bengaluru 560078',
  },
  {
    slug: 'masjid-e-inam-ul-hassan',
    name: 'Masjid-e-Inam-ul-Hassan',
    area: 'Bengaluru',
    address: null,
    photo: null,
    mapsQuery: 'Masjid-e-Inam-ul-Hassan, Bengaluru',
  },
];

export function mapsLink(m: Masjid) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.mapsQuery)}`;
}
