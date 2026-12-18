'use client';

/**
 * Original, procedurally built 3D models for each shop category.
 * Built from simple geometry and canvas textures; no photos or scanned art.
 */
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ArtKey } from '@divinifyy/shared';
import {
  bookCoverTexture,
  clockFaceTexture,
  fabricTexture,
  geometricArtTexture,
  prayerMatTexture,
} from './textures';

// Without an environment map, very metallic surfaces render dark; keep gold semi-metallic.
const GOLD = { color: '#e0b95e', metalness: 0.45, roughness: 0.3, emissive: '#3d2c06', emissiveIntensity: 0.35 };
const CREAM = '#f3ead6';
const EMERALD = '#0d4a3a';

function lathe(points: [number, number][], segments = 48) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}

function Book({ open = false }: { open?: boolean }) {
  const cover = bookCoverTexture();
  if (open) {
    return (
      <group rotation={[-0.5, 0, 0]}>
        {[-1, 1].map((side) => (
          <group key={side} rotation={[0, side * 0.32, 0]}>
            <mesh position={[side * 0.62, 0, 0]}>
              <boxGeometry args={[1.2, 1.6, 0.06]} />
              <meshStandardMaterial color={CREAM} roughness={0.9} />
            </mesh>
            <mesh position={[side * 0.62, 0, -0.05]}>
              <boxGeometry args={[1.26, 1.66, 0.04]} />
              <meshStandardMaterial color={EMERALD} roughness={0.6} />
            </mesh>
            {[...Array(7)].map((_, i) => (
              <mesh key={i} position={[side * 0.62, 0.55 - i * 0.18, 0.035]}>
                <planeGeometry args={[0.9, 0.035]} />
                <meshBasicMaterial color="#9a8f78" />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    );
  }
  return (
    <group rotation={[0.15, -0.5, 0]}>
      {/* pages */}
      <mesh position={[0.03, 0, 0]}>
        <boxGeometry args={[1.18, 1.62, 0.34]} />
        <meshStandardMaterial color={CREAM} roughness={0.95} />
      </mesh>
      {/* covers and spine */}
      {[0.2, -0.2].map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <boxGeometry args={[1.26, 1.7, 0.05]} />
          <meshStandardMaterial
            map={z > 0 ? cover : undefined}
            color={z > 0 ? '#ffffff' : EMERALD}
            roughness={0.55}
            metalness={0.1}
          />
        </mesh>
      ))}
      <mesh position={[-0.63, 0, 0]}>
        <boxGeometry args={[0.06, 1.7, 0.45]} />
        <meshStandardMaterial color={EMERALD} roughness={0.5} />
      </mesh>
      {/* gilt page edges */}
      <mesh position={[0.62, 0, 0]}>
        <boxGeometry args={[0.02, 1.6, 0.33]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
    </group>
  );
}

function Rehal() {
  const wood = { color: '#8a5a33', roughness: 0.7 };
  return (
    <group rotation={[0, -0.6, 0]}>
      {[1, -1].map((s) => (
        <mesh key={s} rotation={[s * 0.55, 0, 0]}>
          <boxGeometry args={[1.5, 0.06, 1.7]} />
          <meshStandardMaterial {...wood} />
        </mesh>
      ))}
      <mesh position={[0, 0.55, 0]} rotation={[-0.55, 0, 0]}>
        <boxGeometry args={[0.3, 0.02, 0.3]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
    </group>
  );
}

function Mat() {
  const tex = prayerMatTexture();
  const geo = useMemo(() => {
    // a gently rolled end at the top
    const g = new THREE.PlaneGeometry(1.4, 2.6, 1, 40);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0.9) {
        const t = (y - 0.9) / 0.4;
        pos.setZ(i, Math.sin(t * Math.PI * 0.9) * 0.18);
        pos.setY(i, 0.9 + Math.sin(t * Math.PI * 0.5) * 0.36);
      }
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} rotation={[-1.05, 0, 0.35]}>
      <meshStandardMaterial map={tex} roughness={0.85} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Tasbih({ count = 33, color = '#5b3a29' }: { count?: number; color?: string }) {
  const beads = useMemo(
    () =>
      [...Array(count)].map((_, i) => {
        const a = (i / count) * Math.PI * 2;
        // slightly teardrop loop
        const r = 0.9 + 0.18 * Math.sin(a / 2);
        return [Math.sin(a) * r * 0.85, Math.cos(a) * r, 0] as [number, number, number];
      }),
    [count],
  );
  return (
    <group rotation={[0.4, 0, 0]}>
      {beads.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.095, 20, 20]} />
          <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
        </mesh>
      ))}
      {/* imam bead and tassel */}
      <mesh position={[0, -1.08, 0]}>
        <cylinderGeometry args={[0.07, 0.11, 0.26, 24]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh position={[0, -1.42, 0]}>
        <coneGeometry args={[0.14, 0.45, 24, 1, true]} />
        <meshStandardMaterial color="#c9a24c" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Cap({ embroidered = true }: { embroidered?: boolean }) {
  return (
    <group rotation={[0.35, 0, 0]} position={[0, -0.3, 0]}>
      <mesh>
        <cylinderGeometry args={[0.95, 0.95, 0.75, 48, 1, true]} />
        <meshStandardMaterial map={fabricTexture('#f4f1ea')} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.375, 0]}>
        <sphereGeometry args={[0.95, 48, 16, 0, Math.PI * 2, 0, Math.PI / 6]} />
        <meshStandardMaterial map={fabricTexture('#f4f1ea')} roughness={0.9} />
      </mesh>
      {embroidered &&
        [0.15, -0.1].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.955, 0.018, 8, 64]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
        ))}
    </group>
  );
}

function Speaker() {
  return (
    <group rotation={[0.1, -0.5, 0]}>
      <RoundedBox args={[1.2, 1.6, 0.6]} radius={0.12} smoothness={4}>
        <meshStandardMaterial color="#1c2b27" roughness={0.4} metalness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.2, 0.31]}>
        <circleGeometry args={[0.42, 48]} />
        <meshStandardMaterial color="#0f1715" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.2, 0.315]} rotation={[0, 0, 0]}>
        <ringGeometry args={[0.42, 0.47, 48]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      {[-0.3, 0, 0.3].map((x) => (
        <mesh key={x} position={[x, -0.5, 0.31]}>
          <circleGeometry args={[0.07, 24]} />
          <meshStandardMaterial color="#d4ae5c" emissive="#6b5420" />
        </mesh>
      ))}
    </group>
  );
}

function Garment({ color, trim }: { color: string; trim: string }) {
  const body = useMemo(
    () =>
      lathe([
        [0.0, 1.25],
        [0.3, 1.22],
        [0.42, 1.05],
        [0.5, 0.6],
        [0.62, -0.2],
        [0.78, -1.1],
        [0.8, -1.2],
      ]),
    [],
  );
  return (
    <group>
      <mesh geometry={body} scale={[1, 1, 0.55]}>
        <meshStandardMaterial map={fabricTexture(color)} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* sleeves */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.62, 0.55, 0]} rotation={[0, 0, s * 0.35]}>
          <cylinderGeometry args={[0.13, 0.2, 1.1, 24]} />
          <meshStandardMaterial map={fabricTexture(color)} roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, 0.29]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.04, 1.6, 0.01]} />
        <meshStandardMaterial color={trim} metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Attar() {
  const bottle = useMemo(
    () => lathe([[0, -0.7], [0.45, -0.7], [0.55, -0.4], [0.5, 0.1], [0.18, 0.45], [0.12, 0.6], [0, 0.6]]),
    [],
  );
  const stopper = useMemo(() => lathe([[0, 0.55], [0.14, 0.55], [0.2, 0.75], [0.12, 1.15], [0, 1.25]]), []);
  return (
    <group>
      <mesh geometry={bottle}>
        <meshPhysicalMaterial color="#c9874a" transmission={0.6} roughness={0.08} thickness={0.6} ior={1.45} />
      </mesh>
      <mesh geometry={stopper}>
        <meshStandardMaterial {...GOLD} />
      </mesh>
    </group>
  );
}

function Frame() {
  const art = geometricArtTexture();
  return (
    <group rotation={[0, -0.35, 0]}>
      <mesh>
        <boxGeometry args={[1.9, 1.9, 0.12]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh position={[0, 0, 0.065]}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshStandardMaterial map={art} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Clock() {
  const face = clockFaceTexture();
  const hands = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (hands.current) hands.current.rotation.z -= dt * 0.4;
  });
  return (
    <group rotation={[0.15, -0.4, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1, 1, 0.2, 64]} />
        <meshStandardMaterial color={EMERALD} roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.101]}>
        <circleGeometry args={[0.88, 64]} />
        <meshStandardMaterial map={face} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.1]} rotation={[0, 0, 0]}>
        <ringGeometry args={[0.88, 1.0, 64]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <group ref={hands} position={[0, 0, 0.12]}>
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[0.05, 0.6, 0.02]} />
          <meshStandardMaterial color="#0b3d2e" />
        </mesh>
      </group>
      <mesh position={[0.2, 0.08, 0.115]} rotation={[0, 0, -1.2]}>
        <boxGeometry args={[0.06, 0.42, 0.02]} />
        <meshStandardMaterial color="#0b3d2e" />
      </mesh>
    </group>
  );
}

function Dates() {
  const bowl = useMemo(() => lathe([[0, -0.35], [0.7, -0.35], [1.05, 0.05], [1.1, 0.25], [1.0, 0.2], [0.65, -0.25], [0, -0.25]]), []);
  const dates = useMemo(
    () =>
      [...Array(11)].map((_, i) => {
        const a = (i / 11) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.55;
        return { p: [Math.cos(a) * r, 0.1 + (i === 0 ? 0.12 : 0), Math.sin(a) * r] as [number, number, number], a };
      }),
    [],
  );
  return (
    <group rotation={[0.85, 0, 0]}>
      <mesh geometry={bowl}>
        <meshStandardMaterial color="#e9dcc0" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {dates.map(({ p, a }, i) => (
        <mesh key={i} position={p} rotation={[0, a, Math.PI / 2]} scale={[0.16, 0.3, 0.16]}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshStandardMaterial color={i % 3 === 0 ? '#3a1d12' : '#5a2e1a'} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Hamper() {
  return (
    <group rotation={[0.3, -0.6, 0]}>
      <RoundedBox args={[1.6, 1.0, 1.2]} radius={0.06}>
        <meshStandardMaterial color={EMERALD} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.56, 0]}>
        <boxGeometry args={[1.7, 0.14, 1.3]} />
        <meshStandardMaterial color="#0a3a2d" roughness={0.5} />
      </mesh>
      {/* ribbon */}
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.16, 1.16, 1.32]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[1.72, 1.16, 0.16]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.18, 0.72, 0]} rotation={[0, 0, s * 0.6]}>
          <torusGeometry args={[0.16, 0.05, 12, 32]} />
          <meshStandardMaterial {...GOLD} />
        </mesh>
      ))}
    </group>
  );
}

function Lantern() {
  const glow = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (glow.current) glow.current.emissiveIntensity = 1.6 + Math.sin(clock.elapsedTime * 2) * 0.3;
  });
  const top = useMemo(() => lathe([[0, 1.25], [0.12, 1.15], [0.55, 0.75], [0.62, 0.65], [0, 0.65]], 8), []);
  return (
    <group>
      <mesh geometry={top}>
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.5, 0.5, 1.3, 8, 1, true]} />
        <meshStandardMaterial ref={glow} color="#ffd98a" emissive="#ffb84d" emissiveIntensity={1.6} transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      {[...Array(8)].map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48]}>
            <boxGeometry args={[0.04, 1.32, 0.04]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
        );
      })}
      <mesh position={[0, -0.72, 0]}>
        <cylinderGeometry args={[0.6, 0.45, 0.15, 8]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <torusGeometry args={[0.12, 0.03, 8, 24]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
    </group>
  );
}

/** A generic masjid: prayer hall, central dome, two minarets. An illustration, not a replica. */
function Mosque() {
  const white = { color: '#f4efe4', roughness: 0.7 };
  const dome = useMemo(() => lathe([[0, 0.95], [0.18, 0.92], [0.5, 0.72], [0.62, 0.45], [0.6, 0.2], [0.55, 0.12], [0, 0.12]]), []);
  const minaretTop = useMemo(() => lathe([[0, 0.42], [0.06, 0.36], [0.14, 0.2], [0.15, 0.08], [0, 0.08]], 24), []);
  return (
    <group position={[0, -0.85, 0]} rotation={[0.12, 0, 0]} scale={0.78}>
      {/* base platform */}
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[2.6, 0.1, 1.5]} />
        <meshStandardMaterial color="#d9cfb8" roughness={0.9} />
      </mesh>
      {/* prayer hall with arched entrance */}
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[1.5, 0.9, 1.1]} />
        <meshStandardMaterial {...white} />
      </mesh>
      {[-0.45, 0, 0.45].map((x) => (
        <mesh key={x} position={[x, 0.38, 0.555]}>
          <planeGeometry args={[0.26, 0.5]} />
          <meshStandardMaterial color="#0d4a3a" />
        </mesh>
      ))}
      {/* drum and dome */}
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.52, 0.55, 0.22, 32]} />
        <meshStandardMaterial {...white} />
      </mesh>
      <mesh geometry={dome} position={[0, 0.99, 0]}>
        <meshStandardMaterial color="#1f7a62" roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh position={[0, 2.03, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.22, 8]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <mesh position={[0.03, 2.18, 0]} rotation={[0, 0, 0.3]}>
        <torusGeometry args={[0.07, 0.018, 8, 24, Math.PI * 1.4]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      {/* minarets */}
      {[-1.05, 1.05].map((x) => (
        <group key={x} position={[x, 0, 0.35]}>
          <mesh position={[0, 0.85, 0]}>
            <cylinderGeometry args={[0.1, 0.13, 1.7, 16]} />
            <meshStandardMaterial {...white} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.06, 16]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
          <mesh geometry={minaretTop} position={[0, 1.62, 0]}>
            <meshStandardMaterial color="#1f7a62" roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Flat things sway so their decorated front stays in view; round things turn fully. */
const SWAY = new Set<ArtKey>(['frame', 'clock', 'speaker', 'quran', 'mat', 'class', 'rehal', 'hamper', 'mosque']);

export function ProductModel({ art, spin = 0.35 }: { art: ArtKey; spin?: number }) {
  const ref = useRef<THREE.Group>(null);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);
  useFrame(({ clock }, dt) => {
    if (!ref.current || !spin) return;
    if (SWAY.has(art)) ref.current.rotation.y = Math.sin(clock.elapsedTime * spin * 1.6 + phase) * 0.6;
    else ref.current.rotation.y += dt * spin;
  });
  const model = (() => {
    switch (art) {
      case 'quran':
        return <Book />;
      case 'rehal':
        return (
          <group>
            <Rehal />
            <group position={[0, 0.55, 0.05]} scale={0.55} rotation={[-0.55, 0, 0]}>
              <Book open />
            </group>
          </group>
        );
      case 'mat':
        return <Mat />;
      case 'tasbih':
        return <Tasbih />;
      case 'cap':
        return <Cap />;
      case 'speaker':
        return <Speaker />;
      case 'abaya':
        return <Garment color="#1b1b22" trim="#b89656" />;
      case 'thobe':
        return <Garment color="#f1efe8" trim="#c9a24c" />;
      case 'attar':
        return <Attar />;
      case 'frame':
        return <Frame />;
      case 'clock':
        return <Clock />;
      case 'dates':
        return <Dates />;
      case 'class':
        return (
          <group scale={0.9}>
            <Book open />
          </group>
        );
      case 'service':
        return <Lantern />;
      case 'mosque':
        return <Mosque />;
      case 'hamper':
      default:
        return <Hamper />;
    }
  })();
  return <group ref={ref}>{model}</group>;
}

export { Lantern, Tasbih, Book, Mat };
