/** Launch cities with coordinates for prayer times. */
export const CITIES = {
  hyderabad: { name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  mumbai: { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  lucknow: { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  bengaluru: { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  kozhikode: { name: 'Kozhikode', lat: 11.2588, lng: 75.7804 },
} as const;

export type CityKey = keyof typeof CITIES;

export function cityOrDefault(key?: string): CityKey {
  return key && key in CITIES ? (key as CityKey) : 'hyderabad';
}
