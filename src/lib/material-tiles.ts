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

/** Large soft dents, like foil pressed onto a sticker by hand. */
export function dentNormal(size = 512) {
  return heightToNormal(octaves(size, [3, 6, 12], 11), size, 9);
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
  return knitPattern(w);
}

/**
 * Knit jersey (stockinette), drawn in code. Each stitch is a V made of two
 * yarn legs; every leg is a round tube of twisted plies that tucks under the
 * stitch above and below. The colour goes dark in the gaps between legs and
 * rows (not just a bump), so the knit still reads when the light is flat.
 * About 60 stitches across the sticker: small, but readable at normal zoom.
 */
function knitPattern(w: number): Pattern {
  const pitch = Math.max(9, w / 56);
  const cw = pitch, ch = pitch * 0.78;
  const R = 0.235; // yarn radius, in stitch widths
  // One leg: from the top outer corner down to the middle of the V
  const legs = [
    { x0: 0.08, x1: 0.5, side: -1 },
    { x0: 0.92, x1: 0.5, side: 1 },
  ];
  const hash = (a: number, b: number) => {
    let n = (a * 374761393 + b * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  return {
    pitch,
    strength: 2.2,
    at: (x, y) => {
      const col = Math.floor(x / cw), row = Math.floor(y / ch);
      let best = 0, ply = 1, heather = 1;
      // The legs of this stitch and the rows above and below overlap this pixel
      for (let dr = -1; dr <= 1; dr++) {
        const r = row + dr;
        const u = x / cw - col;
        const v = (y / ch - r) * (ch / cw); // in stitch widths, from the top of row r
        const tall = 1.32 * (ch / cw); // a leg runs a little past its own row
        for (const L of legs) {
          const ax = L.x0, ay = -0.12 * (ch / cw), bx = L.x1, by = ay + tall;
          const dx = bx - ax, dy = by - ay;
          const len2 = dx * dx + dy * dy;
          let t = ((u - ax) * dx + (v - ay) * dy) / len2;
          t = Math.min(1, Math.max(0, t));
          const px = ax + dx * t - u, py = ay + dy * t - v;
          // Legs swell in the middle and thin where they tuck under the next row
          const rad = R * (0.78 + 0.32 * Math.sin(t * Math.PI));
          const d = Math.hypot(px, py) / rad;
          if (d >= 1) continue;
          const tube = Math.sqrt(1 - d * d) * (0.55 + 0.45 * Math.sin(t * Math.PI));
          if (tube > best) {
            best = tube;
            // Twisted plies: fine stripes slanting across the yarn
            const along = t * Math.sqrt(len2) / R;
            const across = (px * dy - py * dx) / Math.sqrt(len2) / rad;
            ply = 0.86 + 0.14 * Math.cos((along * 1.6 + across * L.side * 1.2) * Math.PI);
            const k = hash(col, r * 2 + (L.side > 0 ? 1 : 0));
            heather = k < 0.12 ? 1.1 : k > 0.9 ? 0.9 : 1;
          }
        }
      }
      // Gaps between legs and rows go deep and dark
      const lit = smooth(0, 0.55, best);
      const shade = (0.3 + 0.7 * lit) * (best > 0 ? ply : 1) * heather;
      return { h: best, hole: false, shade };
    },
  };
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

export function surfaceRecipe(canvas: HTMLCanvasElement, kind: SurfaceKind, tile?: BakedTile | null) {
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

  // Height -> normal, laid out like the canvas (top row first). The canvas
  // texture flips it, so canvas "down" becomes -v: green uses +dh/dy here.
  const ncanvas = document.createElement("canvas");
  ncanvas.width = nw;
  ncanvas.height = nh;
  const nctx = ncanvas.getContext("2d")!;
  const nimg = nctx.createImageData(nw, nh);
  const at = (x: number, y: number) => height[Math.min(nh - 1, Math.max(0, y)) * nw + Math.min(nw - 1, Math.max(0, x))];
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * p.strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * p.strength;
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
