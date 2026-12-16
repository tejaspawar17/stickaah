import * as THREE from "three";

/**
 * Surface detail for the material finishes (foil, flock, perforated, foam,
 * satin, fleece, mesh, knit). Everything is generated in code, so there are
 * no texture files or licences involved. Two kinds:
 *  - tiled normal maps that repeat across the sticker (dents, fibres, pores)
 *  - "surface recipes" drawn at the sticker's own size, for patterns that
 *    must line up with holes cut into the art (perforations, mesh, knit loops)
 */

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Value noise that wraps at `period` cells, so tiles have no seam. */
function tileNoise(size: number, period: number, seed: number) {
  const r = rng(seed);
  const grid = Array.from({ length: period * period }, () => r());
  const at = (x: number, y: number) => grid[((y + period) % period) * period + ((x + period) % period)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * period;
      const gy = (y / size) * period;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      let fx = gx - x0, fy = gy - y0;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
      out[y * size + x] = a + (b - a) * fy;
    }
  return out;
}

function octaves(size: number, periods: number[], seed: number) {
  const out = new Float32Array(size * size);
  let amp = 1;
  periods.forEach((p, i) => {
    const n = tileNoise(size, p, seed + i * 101);
    for (let k = 0; k < out.length; k++) out[k] += n[k] * amp;
    amp *= 0.5;
  });
  return out;
}

function heightToNormal(h: Float32Array, size: number, strength: number) {
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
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
  return dataTexture(data, size);
}

function dataTexture(data: Uint8Array, size: number) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Textured "orange peel" vinyl (Tejas's glossy ref, 13 Dec): small rounded
 * hammered bumps with creases between them, so a broad light breaks up into
 * mottled glints across the film.
 */
export function peelNormal(size = 512) {
  const a = octaves(size, [22, 44], 53), b = octaves(size, [11], 61);
  const h = new Float32Array(size * size);
  for (let k = 0; k < h.length; k++) h[k] = -Math.abs(a[k]) * 1.0 + b[k] * 0.25; // ridged: rounded cells, sharp seams
  return heightToNormal(h, size, 7);
}

/**
 * The top film of a textured gloss vinyl: the same hammered peel, plus slow
 * waves a few across the sticker. Real film is never perfectly flat; the waves
 * tilt patches of it towards or away from a light, so reflections break into
 * separate glint patches instead of one even sheen. Used once (not tiled).
 */
export function filmNormal(size = 1024) {
  const a = octaves(size, [26, 52], 53), b = octaves(size, [13], 61), w = octaves(size, [3, 6], 71);
  const h = new Float32Array(size * size);
  for (let k = 0; k < h.length; k++) h[k] = -a[k] * 0.7 + b[k] * 0.15 + w[k] * 6;
  return heightToNormal(h, size, 7);
}

/** Large soft dents, like foil pressed onto a sticker by hand. */
export function dentNormal(size = 512) {
  return heightToNormal(octaves(size, [3, 6, 12], 11), size, 9);
}

/**
 * Pebbled plastic grain from Tejas's Blender glossy: two noises multiplied,
 * then squared, so it breaks into separate raised pebbles. `cells` per tile.
 */
export function pebbleNormal(size = 512, cells = 64) {
  const a = tileNoise(size, cells, 71), b = tileNoise(size, cells, 83);
  const h = new Float32Array(size * size);
  for (let k = 0; k < h.length; k++) h[k] = -((a[k] * b[k]) ** 2);
  return heightToNormal(h, size, 2.6);
}

/** Short upright fibres for flocked velvet: fine grain with a slight vertical brush. */
export function fibreNormal(size = 256) {
  const n = octaves(size, [64, 128], 23);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) h[y * size + x] = (n[y * size + x] + n[((y + 1) % size) * size + x] + n[((y + 2) % size) * size + x]) / 3;
  return heightToNormal(h, size, 2.2);
}

/** Open foam pores: small round pits of mixed sizes on a soft lumpy base. */
export function poreNormal(size = 512) {
  const h = octaves(size, [8, 16], 31);
  for (let k = 0; k < h.length; k++) h[k] *= 0.25;
  const r = rng(37);
  for (let p = 0; p < 1400; p++) {
    const cx = r() * size, cy = r() * size, rad = 1.5 + r() ** 2 * 6;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const d = Math.hypot(x - cx, y - cy) / rad;
        if (d >= 1) continue;
        const i = ((y + size) % size) * size + ((x + size) % size);
        h[i] -= Math.sqrt(1 - d * d) * 0.9;
      }
  }
  return heightToNormal(h, size, 1.4);
}

/** Satin stitch: long parallel floss ridges, slightly wavy, in staggered blocks. */
export function satinNormal(size = 256) {
  const wobble = octaves(size, [4, 8], 41);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const t = (x + y) / 2.6 + wobble[i] * 3;
      const ridge = Math.abs(Math.sin(t * Math.PI));
      // Stitch ends: a faint break every few millimetres, staggered per ridge
      const along = (x - y + Math.floor(t) * 7) / 24;
      const end = 1 - 0.35 * Math.exp(-((along - Math.round(along)) ** 2) * 60);
      h[i] = ridge * end;
    }
  return heightToNormal(h, size, 1.8);
}

/** Brushed fleece: soft clumped fuzz. */
export function fleeceNormal(size = 256) {
  return heightToNormal(octaves(size, [16, 32, 64, 128], 53), size, 3);
}

/**
 * Strand tips for the fuzz shells (flock and fleece). Each layer above the
 * surface keeps only the texels brighter than its threshold, so the pile
 * thins out toward the tips, like the shell method used for fur in games.
 */
export function strandMask(size = 256, seed = 61) {
  const r = rng(seed);
  const clump = tileNoise(size, 24, seed + 7);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.min(1, r() * 0.7 + clump[i] * 0.45);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(v * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = dataTexture(data, size);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

// ---------------------------------------------------------------------------
// Surface recipes: patterns drawn at the sticker's own size

export type SurfaceKind = "perforated" | "mesh" | "knit";

type Pattern = {
  pitch: number;
  /** height 0..1 at a canvas pixel, and whether it is a hole */
  at: (x: number, y: number) => { h: number; hole: boolean; shade: number };
  strength: number;
};

const smooth = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

function pattern(kind: SurfaceKind, w: number): Pattern {
  if (kind === "perforated") {
    // Window-perf vinyl: small round holes on a staggered grid
    const pitch = Math.max(9, w / 72);
    const rad = pitch * 0.3;
    return {
      pitch,
      strength: 1.2,
      at: (x, y) => {
        const row = Math.floor(y / (pitch * 0.866));
        const ox = row % 2 ? pitch / 2 : 0;
        const cx = (Math.floor((x - ox) / pitch) + 0.5) * pitch + ox;
        const cy = (row + 0.5) * pitch * 0.866;
        const d = Math.hypot(x - cx, y - cy);
        const lip = 1 - smooth(rad, rad + pitch * 0.18, d);
        return { h: -lip * 0.6, hole: d < rad, shade: 1 - lip * 0.12 };
      },
    };
  }
  if (kind === "mesh") {
    // Sports mesh: rounded diamond holes with plump threads between them
    const pitch = Math.max(14, w / 44);
    return {
      pitch,
      strength: 2.4,
      at: (x, y) => {
        const u = x / pitch, v = y / (pitch * 0.9);
        const row = Math.floor(v);
        const su = u + (row % 2 ? 0.5 : 0);
        const fu = su - Math.floor(su) - 0.5, fv = v - row - 0.5;
        const d = Math.abs(fu) * 1.15 + Math.abs(fv);
        const hole = d < 0.3;
        const h = smooth(0.3, 0.5, d) * (0.75 + 0.25 * Math.cos(d * 6));
        return { h, hole, shade: 0.62 + 0.38 * h };
      },
    };
  }
  // Knit has its own recipe (knitRecipe below)
  return { pitch: Math.max(10, w / 40), strength: 2, at: () => ({ h: 0.5, hole: false, shade: 1 }) };
}

/**
 * Applies a surface pattern to the drawn sticker canvas: punches the holes
 * (all the way through, so the edge layers show them too), shades the
 * threads into the colour, and returns a matching normal map of the same
 * size. A rim along the cut line stays solid so the outline reads clean.
 */
/**
 * A tile baked in Blender (Cycles): its height and its ambient-occlusion
 * shade, sampled across the sticker. `cells` is how many stitches or mesh
 * cells the tile holds across, so it lines up with the pattern's pitch.
 */
export type BakedTile = { height: ImageData; shade: ImageData; cells: number; holeBelow?: number };

function tileReader(img: ImageData) {
  const { width: tw, height: th, data } = img;
  return (u: number, v: number) => {
    const x = ((Math.floor(u * tw) % tw) + tw) % tw;
    const y = ((Math.floor(v * th) % th) + th) % th;
    return data[(y * tw + x) * 4] / 255;
  };
}

function bakedPattern(base: Pattern, tile: BakedTile): Pattern {
  const hAt = tileReader(tile.height), sAt = tileReader(tile.shade);
  const size = base.pitch * tile.cells;
  return {
    pitch: base.pitch,
    strength: base.strength * 1.6,
    at: (x, y) => {
      const u = x / size, v = y / size;
      const h = hAt(u, v);
      // The Blender shade is AO under a white sky: keep its contrast, lift it a little
      const ao = 0.35 + 0.75 * sAt(u, v);
      return { h, hole: tile.holeBelow !== undefined && h < tile.holeBelow, shade: Math.min(1.1, ao) };
    },
  };
}

/** Reads an image's pixels, for baked tiles. */
export function imageData(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, c.width, c.height);
}

export function surfaceRecipe(canvas: HTMLCanvasElement, kind: SurfaceKind, tile?: BakedTile | null, borderPx = 0, knitAcross = 50) {
  if (kind === "knit") return knitRecipe(canvas, borderPx, knitAcross, tile ?? null);
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const p = tile ? bakedPattern(pattern(kind, w), tile) : pattern(kind, w);
  // A solid band along the cut keeps the outline crisp (about 3 holes wide)
  const rim = p.pitch * (kind === "perforated" ? 3 : 1.6);
  const alphaAt = (x: number, y: number) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= w || yi >= h) return 0;
    return px[(yi * w + xi) * 4 + 3];
  };
  const solid = (x: number, y: number) => {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      if (alphaAt(x + Math.cos(ang) * rim, y + Math.sin(ang) * rim) < 128) return true;
    }
    return false;
  };

  // Normal map at half size is plenty for threads this size
  const nw = Math.ceil(w / 2), nh = Math.ceil(h / 2);
  const height = new Float32Array(nw * nh);
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) height[y * nw + x] = p.at(x * 2, y * 2).h;

  const nearEdge = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 4)
    for (let x = 0; x < w; x += 4) {
      if (px[(y * w + x) * 4 + 3] < 128) continue;
      if (solid(x, y)) for (let j = 0; j < 4 && y + j < h; j++) for (let i = 0; i < 4 && x + i < w; i++) nearEdge[(y + j) * w + x + i] = 1;
    }

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 128) continue;
      const s = p.at(x, y);
      if (nearEdge[y * w + x]) {
        // keep the rim flat and solid
        height[Math.floor(y / 2) * nw + Math.floor(x / 2)] = kind === "perforated" ? 0 : height[Math.floor(y / 2) * nw + Math.floor(x / 2)];
        if (kind === "perforated") continue;
      }
      if (s.hole && !nearEdge[y * w + x]) {
        px[i + 3] = 0;
        continue;
      }
      px[i] = Math.min(255, px[i] * s.shade);
      px[i + 1] = Math.min(255, px[i + 1] * s.shade);
      px[i + 2] = Math.min(255, px[i + 2] * s.shade);
    }
  ctx.putImageData(img, 0, 0);

  return normalCanvas(height, nw, nh, p.strength);
}

/**
 * Height -> normal, laid out like the canvas (top row first). The canvas
 * texture flips it, so canvas "down" becomes -v: green uses +dh/dy here.
 */
function normalCanvas(height: Float32Array, nw: number, nh: number, strength: number) {
  const ncanvas = document.createElement("canvas");
  ncanvas.width = nw;
  ncanvas.height = nh;
  const nctx = ncanvas.getContext("2d")!;
  const nimg = nctx.createImageData(nw, nh);
  const at = (x: number, y: number) => height[Math.min(nh - 1, Math.max(0, y)) * nw + Math.min(nw - 1, Math.max(0, x))];
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * nw + x) * 4;
      nimg.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  nctx.putImageData(nimg, 0, 0);
  return ncanvas;
}

// ---------------------------------------------------------------------------
// Knit, drawn in code (Tejas, 11 Dec: "more realistic, border stitched like
// the knitted star patch")

type Stitch = { h: number; ply: number; tone: number; ox: number; oy: number };

const hash2 = (a: number, b: number) => {
  let n = (a * 374761393 + b * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};

/**
 * One stockinette stitch field, in stitch units (X across columns, Y down
 * rows; a row is `rowK` stitch widths tall). Each stitch is a V of two yarn
 * legs; each leg is a round tube of twisted plies that tucks under the next
 * row. Returns the yarn height, the ply stripes, a slight per-stitch tone,
 * and the centre of the stitch that owns this point (so the whole stitch
 * takes one yarn colour, like real colourwork).
 */
function knitAt(X: number, Y: number, rowK: number): Stitch {
  const col = Math.floor(X), row = Math.floor(Y);
  const u = X - col;
  const R = 0.25;
  let best = 0, ply = 1, tone = 1, ox = col + 0.5, oy = row + 0.5;
  for (let dr = -1; dr <= 1; dr++) {
    const r = row + dr;
    const v = (Y - r) * rowK;
    for (let side = -1; side <= 1; side += 2) {
      // From the top outer corner to the bottom middle, a little past the row
      const ax = 0.5 + side * 0.4, ay = -0.16 * rowK;
      const bx = 0.5 + side * 0.04, by = 1.16 * rowK;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      let t = ((u - ax) * dx + (v - ay) * dy) / (len * len);
      t = Math.min(1, Math.max(0, t));
      const px = ax + dx * t - u, py = ay + dy * t - v;
      const rad = R * (0.72 + 0.38 * Math.sin(t * Math.PI));
      const d = Math.hypot(px, py) / rad;
      if (d >= 1) continue;
      // Plump in the middle, sinking where it tucks under the next stitch
      const tube = Math.sqrt(1 - d * d) * (0.5 + 0.5 * Math.sin(t * Math.PI));
      if (tube <= best) continue;
      best = tube;
      const across = (px * dy - py * dx) / len / rad;
      // Twisted plies: soft stripes slanting across the yarn
      ply = 0.88 + 0.12 * Math.cos(((t * len) / R) * 1.7 * Math.PI + across * side * 2.2);
      const k = hash2(col, r * 2 + (side > 0 ? 1 : 0));
      tone = 0.94 + 0.12 * k;
      ox = col + 0.5;
      oy = r + 0.5;
    }
  }
  return { h: best, ply, tone, ox, oy };
}

/**
 * The sticker's outline as ordered pixels. Stray specks also have outlines,
 * so trace from several starting points and keep the longest loop.
 */
function traceOutline(m: Uint8Array, w: number, h: number) {
  let best: number[] = [];
  const seen = new Uint8Array(w * h);
  let tries = 0;
  for (let i = 0; i < w * h && tries < 24; i++) {
    if (!m[i] || seen[i] || (i % w > 0 && m[i - 1])) continue;
    tries++;
    const loop = traceFrom(m, w, h, i);
    for (const j of loop) seen[j] = 1;
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/**
 * Moore-neighbour trace starting at a pixel whose west neighbour is outside.
 * Stops when it is back at the start having come from the same side
 * (Jacob's stopping rule), so it walks the whole outline exactly once.
 */
function traceFrom(m: Uint8Array, w: number, h: number, start: number) {
  const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  const sx = start % w, sy = Math.floor(start / w);
  let px = sx, py = sy;
  let back = 4; // direction from the current pixel to the outside pixel we came from
  const startBack = back;
  const out: number[] = [start];
  for (let step = 0; step < w * h * 2; step++) {
    let moved = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      const qx = px + DX[d], qy = py + DY[d];
      if (!inside(qx, qy)) continue;
      // The last outside neighbour we checked becomes the new backtrack
      const pd = (back + k - 1) % 8;
      const bx = px + DX[pd], by = py + DY[pd];
      px = qx;
      py = qy;
      let nb = 0;
      for (let e = 0; e < 8; e++) if (px + DX[e] === bx && py + DY[e] === by) nb = e;
      back = nb;
      moved = true;
      break;
    }
    if (!moved) break;
    if (px === sx && py === sy && back === startBack) break;
    if (!(px === sx && py === sy)) out.push(py * w + px);
  }
  return out;
}

/**
 * The knit finish. Drawn at the sticker's own size:
 *  - chunky stockinette, about 34 stitches across, every stitch one yarn
 *    colour taken from the art under it (so the picture becomes knitted
 *    colourwork, not a print under a texture)
 *  - deep dark gaps between legs and rows, twisted plies, a little fuzz
 *  - a rolled edge all along the cut line: the knit curls over into a round
 *    rib, its stitches turned to run along the outline, like a knitted patch
 * Returns the matching normal map.
 */
/**
 * `cord` is the knitted cord baked in Blender (real yarn tubes, twisted
 * plies): `cells` stitches along its length, one cord across its height.
 * Without it the edge falls back to the drawn stitches.
 */
function knitRecipe(canvas: HTMLCanvasElement, borderPx: number, across: number, cord: BakedTile | null) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const src = new Uint8ClampedArray(px);
  const cw = Math.max(8, w / across);
  const rowK = 0.8;
  const ch = cw * rowK;

  // Half-size grid: outline, distance to it and position along it
  const nw = Math.ceil(w / 2), nh = Math.ceil(h / 2);
  const m = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) m[y * nw + x] = px[(y * 2 * w + x * 2) * 4 + 3] >= 128 ? 1 : 0;
  const loop = traceOutline(m, nw, nh);
  // A smoothed copy of the outline (pixel steps averaged out), with its
  // length so far and its direction at every point, so the edge stitches
  // run along a clean curve instead of the jagged pixel edge
  const L = loop.length;
  const Sx = new Float32Array(L), Sy = new Float32Array(L), Tx = new Float32Array(L), Ty = new Float32Array(L), Sa = new Float32Array(L);
  const SM = 6;
  for (let k = 0; k < L; k++) {
    let ax = 0, ay = 0;
    for (let o = -SM; o <= SM; o++) {
      const q = loop[(k + o + L) % L];
      ax += q % nw;
      ay += Math.floor(q / nw);
    }
    Sx[k] = ax / (2 * SM + 1);
    Sy[k] = ay / (2 * SM + 1);
  }
  for (let k = 0; k < L; k++) {
    const a = (k - 2 + L) % L, b = (k + 2) % L;
    const tx = Sx[b] - Sx[a], ty = Sy[b] - Sy[a];
    const tl = Math.hypot(tx, ty) || 1;
    Tx[k] = tx / tl;
    Ty[k] = ty / tl;
    if (k > 0) Sa[k] = Sa[k - 1] + Math.hypot(Sx[k] - Sx[k - 1], Sy[k] - Sy[k - 1]);
  }
  const idxOf = new Int32Array(nw * nh).fill(-1);
  const along = new Float32Array(nw * nh).fill(-1);
  loop.forEach((i, k) => {
    idxOf[i] = k;
    along[i] = Sa[k];
  });
  // Nearest outline pixel for every pixel (two-pass propagation)
  const near = new Int32Array(nw * nh).fill(-1);
  const dist = new Float32Array(nw * nh).fill(Infinity);
  for (const i of loop) {
    near[i] = i;
    dist[i] = 0;
  }
  const visit = (x: number, y: number, dx: number, dy: number) => {
    const sx = x + dx, sy = y + dy;
    if (sx < 0 || sy < 0 || sx >= nw || sy >= nh) return;
    const n = near[sy * nw + sx];
    if (n < 0) return;
    const d = Math.hypot(x - (n % nw), y - Math.floor(n / nw));
    const i = y * nw + x;
    if (d < dist[i]) {
      dist[i] = d;
      near[i] = n;
    }
  };
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      visit(x, y, -1, 0); visit(x, y, 0, -1); visit(x, y, -1, -1); visit(x, y, 1, -1);
    }
  for (let y = nh - 1; y >= 0; y--)
    for (let x = nw - 1; x >= 0; x--) {
      visit(x, y, 1, 0); visit(x, y, 0, 1); visit(x, y, 1, 1); visit(x, y, -1, 1);
    }

  // The rolled edge: two or more rows of stitches curled over, wide enough
  // to cover the sticker's border so the border itself is the knitted rib
  // Which way the outline was traced: the edge stitches should point clockwise
  let area = 0;
  for (let k = 0; k < loop.length; k++) {
    const p = loop[k], q = loop[(k + 1) % loop.length];
    area += (p % nw) * Math.floor(q / nw) - (q % nw) * Math.floor(p / nw);
  }
  const travel = area >= 0 ? 1 : -1;
  const total = L ? (Sa[L - 1] + Math.hypot(Sx[0] - Sx[L - 1], Sy[0] - Sy[L - 1])) * 2 : 1;
  const band = Math.max(ch * 2.2, borderPx + ch * 0.4);
  // Edge stitches: one chain of big V stitches as wide as the band, a whole
  // number of them round the outline so the chain closes without a seam
  const rimLen = cord ? band * 0.5 : band * 0.82;
  const cordH = cord ? tileReader(cord.height) : null, cordS = cord ? tileReader(cord.shade) : null;
  const rimCount = Math.max(6, Math.round(total / rimLen));
  // The border's own colour, read along the cut line (white on most stickers)
  let br = 0, bg = 0, bb = 0;
  for (const i of loop) {
    const j = (Math.floor(i / nw) * 2 * w + (i % nw) * 2) * 4;
    br += src[j]; bg += src[j + 1]; bb += src[j + 2];
  }
  const nl = Math.max(1, loop.length);
  br /= nl; bg /= nl; bb /= nl;
  // The edge yarn is the border's own colour (white on most stickers):
  // Tejas, 11 Dec, wants the star patch's way of stitching, in white
  const edgeYarn = [br, bg, bb];
  const isBorder = (j: number) => Math.abs(src[j] - br) + Math.abs(src[j + 1] - bg) + Math.abs(src[j + 2] - bb) < 50;
  const height = new Float32Array(nw * nh);
  const colourAt = (x: number, y: number, fx: number, fy: number) => {
    const xi = Math.min(w - 1, Math.max(0, Math.round(x))), yi = Math.min(h - 1, Math.max(0, Math.round(y)));
    let j = (yi * w + xi) * 4;
    if (src[j + 3] < 128) j = (Math.round(fy) * w + Math.round(fx)) * 4;
    return j;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 128) continue;
      const hi = Math.min(nh - 1, y >> 1) * nw + Math.min(nw - 1, x >> 1);
      const n = near[hi];
      // Distance to the smoothed outline and position along it, in pixels
      let d = dist[hi] * 2, sPos = 0;
      if (n >= 0 && d < band * 1.5) {
        const k = idxOf[n];
        const qx = x / 2 - Sx[k], qy = y / 2 - Sy[k];
        sPos = (((Sa[k] + qx * Tx[k] + qy * Ty[k]) * 2) % total + total) % total;
        d = Math.abs(qx * Ty[k] - qy * Tx[k]) * 2;
      }
      let st: Stitch, ht: number, j: number, roll = 0;
      let rgb: number[] | null = null;
      let cordShade = -1;
      if (n >= 0 && d < band) {
        // Rolled edge: rows run along the outline, stitches follow it round
        const a = d / band;
        // Like a knitted cord laid along the cut: the column of Vs runs along
        // the outline (clockwise), its width spans the band
        const sAlong = (sPos / total) * rimCount;
        const along2 = travel > 0 ? sAlong : rimCount - sAlong;
        if (cordH && cordS && cord) {
          // Sample the baked cord: its length runs along the outline
          const u = along2 / cord.cells, v = 0.04 + a * 0.92;
          const hc = cordH(u, v), sc = cordS(u, v);
          st = { h: hc, ply: 1, tone: 1, ox: 0, oy: 0 };
          roll = 1;
          ht = hc * 2.2;
          cordShade = 0.42 + 0.66 * sc;
        } else {
          st = knitAt(0.03 + a * 0.94, along2 * (1 / rowK) * 0.82, rowK);
          roll = Math.pow(Math.sin(Math.PI * Math.min(1, a)), 0.6);
          ht = 0.55 * st.h + 1.3 * roll;
        }
        // Each edge stitch takes the colour right at the cut line
        rgb = edgeYarn;
        j = i;
      } else {
        st = knitAt(x / cw, y / ch, rowK);
        ht = st.h;
        j = colourAt(st.ox * cw, st.oy * ch, x, y);
        // White border left in a tight curve (beyond the cord): knit it in the
        // art colour found further in, straight away from the edge
        if (n >= 0 && d < band * 1.8 && isBorder(j)) {
          const ex = (n % nw) * 2, ey = Math.floor(n / nw) * 2;
          const dl = Math.hypot(x - ex, y - ey) || 1;
          for (let t = d + ch; t < d + band * 4; t += ch * 0.5) {
            const qx = Math.round(ex + ((x - ex) / dl) * t), qy = Math.round(ey + ((y - ey) / dl) * t);
            if (qx < 0 || qy < 0 || qx >= w || qy >= h) break;
            const q = (qy * w + qx) * 4;
            if (src[q + 3] >= 128 && !isBorder(q)) {
              j = q;
              break;
            }
          }
        }
      }
      const lit = smooth(0, 0.5, st.h);
      let shade = (0.34 + 0.66 * lit) * (st.h > 0 ? st.ply : 1) * st.tone;
      if (cordShade >= 0) shade = cordShade;
      else if (n >= 0 && d < band) shade *= 0.55 + 0.5 * roll;
      // The fold where the roll turns under: a soft dark crease
      // Soft shadow of the raised cord on the knit just inside it
      else if (n >= 0 && d < band * 1.9) shade *= 0.5 + 0.5 * smooth(band, band * 1.9, d);
      // Yarn fuzz: tiny fibres catching light, mostly over the gaps
      const f = hash2(x, y);
      shade *= 0.95 + 0.1 * f;
      if (st.h < 0.25 && f > 0.93) shade = Math.max(shade, 0.7);
      px[i] = Math.min(255, (rgb ? rgb[0] : src[j]) * shade);
      px[i + 1] = Math.min(255, (rgb ? rgb[1] : src[j + 1]) * shade);
      px[i + 2] = Math.min(255, (rgb ? rgb[2] : src[j + 2]) * shade);
      if (!(x & 1) && !(y & 1)) height[hi] = ht;
    }
  ctx.putImageData(img, 0, 0);
  // The path for the raised 3D cord: the smoothed outline moved in by half
  // the band, in canvas pixels, about every 4 px
  const path: number[] = [];
  for (let k = 0; k < L; k += 2) {
    const nx = -Ty[k], ny = Tx[k];
    const off = band / 4; // half-res pixels
    let sx = Sx[k] + nx * off, sy = Sy[k] + ny * off;
    const xi = Math.round(sx), yi = Math.round(sy);
    if (!(xi >= 0 && yi >= 0 && xi < nw && yi < nh && m[yi * nw + xi])) {
      sx = Sx[k] - nx * off;
      sy = Sy[k] - ny * off;
    }
    path.push(sx * 2, sy * 2);
  }
  return Object.assign(normalCanvas(height, nw, nh, 2.4), { knitCord: { path, band, w, h } });
}

/** The raised cord's path (canvas px, x,y pairs, closed) and width, set by the knit recipe. */
export type KnitCord = { path: number[]; band: number; w: number; h: number };

/** A normal map (canvas) from a grey height image, wrapping at the edges. */
export function heightImageToNormal(img: HTMLImageElement, strength: number) {
  const d = imageData(img);
  const h = new Float32Array(d.width * d.height);
  for (let i = 0; i < h.length; i++) h[i] = d.data[i * 4] / 255;
  return normalCanvas(h, d.width, d.height, strength);
}
