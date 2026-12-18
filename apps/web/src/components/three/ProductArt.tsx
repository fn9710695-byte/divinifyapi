'use client';

import { OrbitControls, PerspectiveCamera, View } from '@react-three/drei';
import { useEffect, useState } from 'react';
import type { ArtKey } from '@divinifyy/shared';
import { ProductModel } from './ProductModel';
import { variantFor } from './variant';

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function Lights() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <hemisphereLight args={['#fff6e0', '#2b4a3f', 0.9]} />
      <directionalLight position={[3, 4, 5]} intensity={1.8} />
      <directionalLight position={[-4, 2, -3]} intensity={0.5} color="#bfe3d6" />
      <pointLight position={[0, -2, 3]} intensity={6} color="#ffd38a" />
    </>
  );
}

/** A small rotating 3D model in the page flow, e.g. on a product card. */
export function ProductArt({ art, className = 'product-art', title }: { art: ArtKey; className?: string; title?: string }) {
  const reduced = useReducedMotion();
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 0, 4.4]} fov={40} />
      <Lights />
      <ProductModel art={art} spin={reduced ? 0 : 0.4} variant={title ? variantFor(title) : undefined} />
    </View>
  );
}

/** A larger model the shopper can rotate and zoom. */
export function ProductViewer({ art, title }: { art: ArtKey; title?: string }) {
  return (
    <View className="product-viewer">
      <PerspectiveCamera makeDefault position={[0, 0.3, 4.6]} fov={40} />
      <Lights />
      <ProductModel art={art} spin={0.15} variant={title ? variantFor(title) : undefined} />
      <OrbitControls enablePan={false} minDistance={2.6} maxDistance={7} />
    </View>
  );
}
