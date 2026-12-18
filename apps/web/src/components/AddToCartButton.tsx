'use client';

import { useState } from 'react';
import { CartLine, addToCart } from '@/lib/client';

export function AddToCartButton({ line, label = 'Add to cart' }: { line: Omit<CartLine, 'quantity'>; label?: string }) {
  const [added, setAdded] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        addToCart(line);
        setAdded(true);
        setTimeout(() => setAdded(false), 1500);
      }}
    >
      {added ? 'Added ✓' : label}
    </button>
  );
}
