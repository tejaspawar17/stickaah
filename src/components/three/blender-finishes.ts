import * as THREE from "three";
import type { GlossyFilm } from "@/lib/glossy-film";
import type { HoloFilm } from "@/lib/holo-print";
import { pebbleNormal } from "@/lib/material-tiles";

/**
 * Tejas's own Blender materials (14 Dec), rebuilt from their node trees.
 *
 * Holo ("Holo foil Sticker.blend"): the foil is all in the base colour, on a
 * flat metallic surface with no clear coat. Bottom to top: art, Voronoi chips
 * (Divide), ridged noise (Linear Light), Magic texture rings (Linear Light).
 * Chips and ridges are looked up at position + 0.5 x reflection direction, so
 * they slide and reshuffle as the sticker tilts.
 *   chips:      all over, strongest in a soft band across the sticker
 *   highlights: only on the bright parts of the art, minus a narrow band
 * In Blender the band follows the camera; here it sweeps with the tilt.
 *
 * Glossy ("Glossy Sticker with texture.blend"): 70% metallic print, no coat,
 * with a fine pebbled grain.
 */
type Uniforms = Record<string, { value: unknown }>;
type Props = Partial<THREE.MeshPhysicalMaterialParameters>;

export const isBlenderHolo = (film: HoloFilm) => film === "chips" || film === "highlights";

const COMMON = /* glsl */ `
#include <common>
uniform sampler2D uWhiteMask;
uniform float uHasWhite;

vec3 bfHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
/** Signed gradient noise, about -1..1. */
float bfNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r[8];
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    r[k] = dot(normalize(bfHash(i + c) * 2.0 - 1.0 + 1e-4), f - c);
  }
  return 1.5 * mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y),
                   mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z);
}
/** Ridged multifractal with Offset 0: later octaves fade at once, two are enough. */
float bfRidged(vec3 p) {
  float a = bfNoise(p);
  a *= a;
  float b = bfNoise(p * 2.0);
  return a + 0.5 * b * b * a;
}
/** Voronoi F1 cell colour. */
vec3 bfChips(vec3 p) {
  vec3 ip = floor(p), best = ip;
  float bd = 1e9;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = ip + vec3(float(x), float(y), float(z));
    vec3 d = c + bfHash(c) - p;
    float dd = dot(d, d);
    if (dd < bd) { bd = dd; best = c; }
  }
  return bfHash(best + 71.7);
}
/** Blender's Magic texture: scale 7, distortion 7, depth 2. */
vec3 bfRings(vec2 uv) {
  vec3 p = vec3(uv, 1.0) * 7.0;
  float x = sin((p.x + p.y + p.z) * 5.0) * 7.0;
  float y = cos((-p.x + p.y - p.z) * 5.0) * 7.0;
  float z = -cos((-p.x - p.y + p.z) * 5.0) * 7.0;
  y = -cos(x - y + z) * 7.0;
  x = cos(x - y - z) * 7.0;
  return 0.5 - vec3(x, y, z) / 14.0;
}
/** Full dielectric Fresnel, as in Blender's Layer Weight node. */
float bfFresnel(float c, float ior) {
  float g = sqrt(ior * ior - 1.0 + c * c);
  float a = (g - c) / (g + c);
  float b = (c * (g + c) - 1.0) / (c * (g - c) + 1.0);
  return 0.5 * a * a * (1.0 + b * b);
}
`;

const SURFACE = (highlights: boolean) => /* glsl */ `
#include <normal_fragment_maps>
{
  vec2 size = vec2(textureSize(map, 0));
  vec2 uv = vMapUv * size / max(size.x, size.y);
  vec3 R = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
  // Blender is z-up: depth drives the card's height, height drives the slice
  vec3 p = vec3(uv, 1.0) + 0.5 * vec3(R.x, -R.z, R.y);

  // The band, with the tilt added so it sweeps
  const float d = 2.9;
  vec2 q = vMapUv - 0.5;
  float c = min(1.0, abs(q.x * q.x + 2.0 * d * (q.y + 0.45 * R.y)) / (dot(q, q) + d * d));
  vec3 art = diffuseColor.rgb;
  ${
    highlights
      ? `float lum = dot(art, vec3(0.2126, 0.7152, 0.0722));
  float k = clamp(smoothstep(0.2873, 0.6436, lum) - smoothstep(0.4982, 1.0, bfFresnel(c, 1.25)), 0.0, 1.0);`
      : `// Slightly wider than Blender: our tone mapping fades the weak end sooner
  float k = smoothstep(0.0, 1.0, bfFresnel(c * 0.75, 1.4286));`
  }
  // White ink hides the film
  k *= 1.0 - bfWhite;

  if (k > 0.002) {
    vec3 col = mix(art, art / max(bfChips(p * 80.0), vec3(0.02)), k);
    vec3 n = p * 100.0;
    col += k * 2.0 * (vec3(bfRidged(n), bfRidged(n + 37.2), bfRidged(n + 81.9)) - 0.5);
    col += k * 0.675 * 2.0 * (bfRings(uv) - 0.5);
    diffuseColor.rgb = clamp(col, 0.0, 1.0);
  }
}
`;

export function blenderHoloProps(film: HoloFilm, uniforms: Uniforms): Props {
  const highlights = film === "highlights";
  return {
    metalness: 0.673,
    roughness: 0.236,
    onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, { uWhiteMask: uniforms.uWhiteMask, uHasWhite: uniforms.uHasWhite });
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", COMMON)
        .replace(
          "#include <metalnessmap_fragment>",
          "#include <metalnessmap_fragment>\nfloat bfWhite = uHasWhite > 0.5 ? texture2D(uWhiteMask, vMapUv).r : 0.0;\nmetalnessFactor *= 1.0 - bfWhite;\nroughnessFactor = mix(roughnessFactor, 0.55, bfWhite);",
        )
        .replace("#include <normal_fragment_maps>", SURFACE(highlights));
    },
    customProgramCacheKey: () => `blender-holo-${film}-v1`,
  } as Props;
}

/** Pebbles across the sticker. Blender has about 400; finer than this shimmers on screen. */
const PEBBLES = 300;
const TILE = 64;
let pebbles: THREE.Texture | null = null;

export function blenderGlossyProps(film: GlossyFilm, aspect: number): Props {
  if (film === "smooth" || film === "textured") return {};
  pebbles ??= pebbleNormal(512, TILE);
  const map = pebbles.clone();
  const n = PEBBLES / TILE;
  map.repeat.set(aspect >= 1 ? n : n * aspect, aspect >= 1 ? n / aspect : n);
  map.needsUpdate = true;
  return {
    metalness: 0.7,
    roughness: 0.33,
    clearcoat: 0,
    normalMap: map,
    normalScale: new THREE.Vector2(0.75, 0.75),
  };
}

/** Black textured border (Glossy B): paints everything outside the art near-black. */
export function blackBorder(canvas: HTMLCanvasElement, borderMask: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const m = borderMask.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  for (let i = 0; i < m.length; i += 4) {
    const a = img.data[i + 3];
    if (!a) continue;
    const k = Math.min(1, m[i] / a); // the mask is border coverage x sticker alpha
    for (let c = 0; c < 3; c++) img.data[i + c] = Math.round(img.data[i + c] * (1 - k) + 40 * k);
  }
  ctx.putImageData(img, 0, 0);
}
