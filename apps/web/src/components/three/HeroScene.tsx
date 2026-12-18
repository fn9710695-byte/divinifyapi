'use client';

/**
 * The home page hero: a gold eight-pointed star turning slowly in a night
 * sky, with a lantern, a Quran, a tasbih and a prayer mat floating around it.
 */
import { Float, PerspectiveCamera, Sparkles, Stars, View } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lights } from './ProductArt';
import { ProductModel } from './ProductModel';

function GoldStar() {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI / 8) * i - Math.PI / 2;
      const r = i % 2 === 0 ? 1.5 : 1.05;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const hole = new THREE.Path();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      if (i === 0) hole.moveTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62);
      else hole.lineTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62);
    }
    shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 });
  }, []);
  useFrame((_, dt) => {
    if (ref.current) {
      ref.current.rotation.y += dt * 0.25;
      ref.current.rotation.z += dt * 0.05;
    }
  });
  return (
    <group ref={ref}>
      <mesh geometry={geo} position={[0, 0, -0.14]}>
        <meshStandardMaterial color="#e3bb62" metalness={0.5} roughness={0.25} emissive="#5a3f08" emissiveIntensity={0.45} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.04, 12, 96]} />
        <meshStandardMaterial color="#f3d690" metalness={0.5} roughness={0.2} emissive="#6b4c10" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

function Orbit({ radius, speed, offset, y = 0, children }: { radius: number; speed: number; offset: number; y?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime * speed + offset;
    ref.current.position.set(Math.cos(t) * radius, y + Math.sin(t * 1.3) * 0.25, Math.sin(t) * radius * 0.55);
  });
  return <group ref={ref}>{children}</group>;
}

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 900px)');
    setWide(m.matches);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export function HeroScene() {
  const wide = useWide();
  return (
    <View className="hero-scene">
      <PerspectiveCamera makeDefault position={[0, 0.4, 7.5]} fov={42} />
      <Lights />
      <Stars radius={60} depth={30} count={1800} factor={3} fade speed={0.6} />
      <Sparkles count={60} scale={[9, 5, 4]} size={2.2} speed={0.3} color="#f3d690" />
      {/* On wide screens the scene sits to the right of the headline. */}
      <group position={wide ? [2.6, 0, 0] : [0, -0.6, -2]} scale={wide ? 1 : 0.8}>
      <GoldStar />
      <Orbit radius={3.1} speed={0.22} offset={0} y={0.6}>
        <Float speed={2} floatIntensity={0.6}>
          <group scale={0.55}>
            <ProductModel art="service" spin={0.4} />
          </group>
        </Float>
      </Orbit>
      <Orbit radius={3.1} speed={0.22} offset={Math.PI / 2} y={-0.4}>
        <group scale={0.45}>
          <ProductModel art="quran" spin={0.5} />
        </group>
      </Orbit>
      <Orbit radius={3.1} speed={0.22} offset={Math.PI} y={0.3}>
        <group scale={0.42}>
          <ProductModel art="tasbih" spin={0.6} />
        </group>
      </Orbit>
      <Orbit radius={3.1} speed={0.22} offset={(3 * Math.PI) / 2} y={-0.5}>
        <group scale={0.38}>
          <ProductModel art="mat" spin={0.4} />
        </group>
      </Orbit>
      </group>
    </View>
  );
}
