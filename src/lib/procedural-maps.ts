import * as THREE from "three";

/**
 * Small procedural textures so every finish has real surface detail without
 * downloading image files. Each map is a tileable height field turned into a
 * normal map.
 */
function heightToNormal(h: Float32Array, size: number, strength: number) {
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Woven threads, for the fabric patch finish. */
export function weaveNormal(size = 256) {
  const h = new Float32Array(size * size);
  const cell = 8;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x % cell) / cell;
      const v = (y % cell) / cell;
      const over = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
      h[y * size + x] = over ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI);
    }
  return heightToNormal(h, size, 1.6);
}

/** Random creases, for crumpled vinyl. */
export function creaseNormal(size = 512) {
  const h = new Float32Array(size * size);
  const r = rng(7);
  const lines = Array.from({ length: 26 }, () => ({
    a: r() * Math.PI,
    c: r() * size,
    s: 0.4 + r() * 0.8,
  }));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const l of lines) {
        const d = x * Math.cos(l.a) + y * Math.sin(l.a) - l.c;
        v += l.s * Math.exp(-Math.abs(d) / 14) * Math.sign(d);
      }
      h[y * size + x] = v;
    }
  return heightToNormal(h, size, 0.9);
}

/** Fine speckle, for glitter and paper grain. */
export function speckleNormal(size = 256, seed = 3) {
  const h = new Float32Array(size * size);
  const r = rng(seed);
  for (let i = 0; i < h.length; i++) h[i] = r();
  return heightToNormal(h, size, 1.2);
}

/** Satin stitch ridges, for embroidered borders. */
export function stitchNormal(size = 256) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      h[y * size + x] = Math.abs(Math.sin(((x + y) / 3) * Math.PI)) * 0.8;
    }
  return heightToNormal(h, size, 2.2);
}

/** Smooth swirling bands, used as a thin-film thickness map for holo foil. */
export function swirlMap(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n =
        Math.sin(u * 2 + Math.sin(v * 3) * 1.5) * 0.5 +
        Math.sin(v * 2 + Math.cos(u * 3) * 1.2) * 0.35 +
        Math.sin((u + v) * 4) * 0.15;
      const g = Math.round((n * 0.5 + 0.5) * 255);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
