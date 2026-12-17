'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCart } from '@/lib/client';

/** Header link showing how many items are in the cart. */
export function CartLink() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(getCart().reduce((n, l) => n + l.quantity, 0));
    update();
    window.addEventListener('cart-changed', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('cart-changed', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return <Link href="/cart">Cart{count ? ` (${count})` : ''}</Link>;
}
