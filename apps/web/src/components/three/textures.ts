'use client';

/**
 * Procedural textures drawn on a canvas: original geometric designs, so no
 * photos or copyrighted artwork are needed. Cached per key.
 */
import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** An eight-pointed star (two overlapping squares), centred at x, y. */
export function star8(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.62;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}

/** Prayer mat: border bands, a mihrab arch and a field of stars. */
export function prayerMatTexture(base = '#7a1f2b', accent = '#d8b15a') {
  return make(`mat-${base}-${accent}`, 512, 1024, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // borders
    ctx.strokeStyle = accent;
    for (const [inset, width] of [[18, 10], [44, 4], [60, 2]] as const) {
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }
    // border diamonds
    ctx.fillStyle = accent;
    for (let y = 90; y < h - 60; y += 48) {
      for (const x of [31, w - 31]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 9);
        ctx.lineTo(x + 7, y);
        ctx.lineTo(x, y + 9);
        ctx.lineTo(x - 7, y);
        ctx.fill();
      }
    }
    // mihrab arch
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(110, h - 110);
    ctx.lineTo(110, 330);
    ctx.quadraticCurveTo(110, 170, w / 2, 120);
    ctx.quadraticCurveTo(w - 110, 170, w - 110, 330);
    ctx.lineTo(w - 110, h - 110);
    ctx.stroke();
    // hanging lamp
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 150);
    ctx.lineTo(w / 2, 250);
    ctx.stroke();
    star8(ctx, w / 2, 275, 26);
    ctx.fill();
    // field of small stars
    ctx.globalAlpha = 0.55;
    for (let y = 400; y < h - 140; y += 70) {
      for (let x = 160; x <= w - 160; x += 64) {
        star8(ctx, x + ((y / 70) % 2) * 32 - 16, y, 12);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  });
}

/** Book cover: deep colour, gold frame and a central star medallion (no text). */
export function bookCoverTexture(base = '#0d4a3a', accent = '#d8b15a') {
  return make(`cover-${base}-${accent}`, 512, 704, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.lineWidth = 3;
    ctx.strokeRect(50, 50, w - 100, h - 100);
    ctx.fillStyle = accent;
    star8(ctx, w / 2, h / 2, 120);
    ctx.fill();
    ctx.fillStyle = base;
    star8(ctx, w / 2, h / 2, 92);
    ctx.fill();
    ctx.fillStyle = accent;
    star8(ctx, w / 2, h / 2, 54);
    ctx.fill();
    for (const [x, y] of [[50, 50], [w - 50, 50], [50, h - 50], [w - 50, h - 50]]) {
      star8(ctx, x, y, 26);
      ctx.fill();
    }
  });
}

/** Geometric wall art: interlaced star tiling inside a frame (no calligraphy). */
export function geometricArtTexture() {
  return make('geo-art', 512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0b3d2e');
    g.addColorStop(1, '#14523f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e2c27a';
    ctx.lineWidth = 3;
    for (let y = 0; y <= h; y += 128) {
      for (let x = 0; x <= w; x += 128) {
        star8(ctx, x, y, 60);
        ctx.stroke();
        star8(ctx, x + 64, y + 64, 34);
        ctx.stroke();
      }
    }
  });
}

/** Clock face with hour marks and a star at the centre. */
export function clockFaceTexture() {
  return make('clock', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f7f1e3';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b3d2e';
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI / 6) * i;
      ctx.lineWidth = i % 3 === 0 ? 14 : 6;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.sin(a) * 200, h / 2 - Math.cos(a) * 200);
      ctx.lineTo(w / 2 + Math.sin(a) * 228, h / 2 - Math.cos(a) * 228);
      ctx.stroke();
    }
    // a small panel for prayer times
    ctx.fillStyle = '#0b3d2e';
    ctx.fillRect(w / 2 - 90, h / 2 + 70, 180, 50);
    ctx.fillStyle = '#e2c27a';
    for (let i = 0; i < 5; i++) ctx.fillRect(w / 2 - 78 + i * 34, h / 2 + 85, 22, 20);
    ctx.fillStyle = '#c9a24c';
    star8(ctx, w / 2, h / 2, 22);
    ctx.fill();
  });
}

/** Woven fabric: subtle diagonal weave in a given colour. */
export function fabricTexture(base: string) {
  return make(`fabric-${base}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#ffffff';
    for (let i = -h; i < w; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}
