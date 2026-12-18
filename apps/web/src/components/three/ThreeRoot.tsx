'use client';

/**
 * One WebGL canvas for the whole site. Pages place <View> elements in the
 * normal page flow and drei draws each scene into that element's area of
 * the shared canvas. One context, many 3D views, smooth scrolling.
 */
import { View } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';

export function ThreeRoot({ children }: { children: React.ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebgl(!!(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebgl(false);
    }
    setReady(true);
  }, []);

  return (
    <div ref={container} className="three-root">
      {children}
      {ready && webgl && (
        <Canvas
          className="three-canvas"
          eventSource={container as React.RefObject<HTMLElement>}
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true }}
          style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}
        >
          <View.Port />
        </Canvas>
      )}
    </div>
  );
}
