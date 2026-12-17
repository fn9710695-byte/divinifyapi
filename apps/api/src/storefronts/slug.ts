import { badRequest } from '../common/errors';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(['admin', 'api', 'zakat', 'login', 'settings', 'divinifyy', 'support', 'shop', 'cart', 'dashboard']);

/** Store addresses: divinifyy.com/s/<slug> */
export function validateSlug(slug: string) {
  if (slug.length < 3 || slug.length > 60 || !SLUG_RE.test(slug)) {
    throw badRequest('Store address must be 3-60 lowercase letters, numbers and single hyphens');
  }
  if (RESERVED.has(slug)) throw badRequest('That store address is reserved');
}
