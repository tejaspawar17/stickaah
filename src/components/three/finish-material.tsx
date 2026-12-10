"use client";

import * as React from "react";
import * as THREE from "three";
import type { Finish } from "@/lib/editor-store";
import { TEXTURE_SETS, loadImage } from "@/lib/finish-textures";
import {
  creaseNormal,
  speckleNormal,
  stitchNormal,
  swirlMap,
  weaveNormal,
} from "@/lib/procedural-maps";
import { dentNormal, fibreNormal, fleeceNormal, poreNormal, satinNormal, strandMask } from "@/lib/material-tiles";

type Maps = ReturnType<typeof makeMaps>;
function makeMaps() {
  return {
    weave: weaveNormal(),
    crease: creaseNormal(),
    speckle: speckleNormal(),
    grain: speckleNormal(256, 11),
    stitch: stitchNormal(),
    swirl: swirlMap(),
    dent: dentNormal(),
    fibre: fibreNormal(),
    pore: poreNormal(),
    satin: satinNormal(),
    fleece: fleeceNormal(),
    strands: strandMask(),
  };
}

export type Scans = { normal?: THREE.Texture; normalScale?: number; roughness?: THREE.Texture; ao?: THREE.Texture; aoIntensity?: number };

/** Loads the scanned normal and roughness maps for a finish, if present. */
export function useScanMaps(finish: Finish): Scans {
  const [scans, setScans] = React.useState<Scans>({});
  React.useEffect(() => {
    let cancelled = false;
    const set = TEXTURE_SETS[finish];
    const load = (src: string, tile: number, color = false) =>
      loadImage(src).then((img) => {
        if (!img) return undefined;
        const t = new THREE.Texture(img);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(tile, tile);
        t.anisotropy = 8;
        if (color) t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      });
    Promise.all([
      set?.normal ? load(set.normal.src, set.normal.tile) : undefined,
      set?.roughness ? load(set.roughness.src, set.roughness.tile) : undefined,
      set?.ao ? load(set.ao.src, set.ao.tile) : undefined,
    ]).then(([normal, roughness, ao]) => {
      if (!cancelled) setScans({ normal, normalScale: set?.normal?.scale, roughness, ao, aoIntensity: set?.ao?.intensity });
    });
    return () => {
      cancelled = true;
    };
  }, [finish]);
  return scans;
}

let shared: Maps | null = null;
export function useFinishMaps() {
  return React.useMemo(() => (shared ??= makeMaps()), []);
}

function tiled(tex: THREE.Texture, repeat: number) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * Physical material settings for each finish. These run in real time on the
 * GPU: clearcoat for gloss, thin-film iridescence for holo foil, sheen and a
 * weave normal map for fabric, crease normals for crumpled vinyl.
 */
export function finishProps(
  finish: Finish,
  maps: Maps,
  scans: Scans = {},
): Partial<THREE.MeshPhysicalMaterialParameters> {
  const base = proceduralProps(finish, maps);
  if (scans.normal) {
    const s = scans.normalScale ?? 1;
    base.normalMap = scans.normal;
    base.normalScale = new THREE.Vector2(s, s);
  }
  if (scans.roughness) base.roughnessMap = scans.roughness;
  if (scans.ao) {
    base.aoMap = scans.ao;
    base.aoMapIntensity = scans.aoIntensity ?? 1;
  }
  return base;
}

/**
 * Finishes whose look is fully built in the 2D layer stack, like a Photoshop
 * mockup. The 3D material then shows the image as it is (emissive), and the
 * lights only add a little shading and the moving sheen as it tilts.
 */
export const BAKED_FINISHES: Finish[] = ["paper", "stamp", "fabric", "stitch", "crumpled", "comic"];

export function bakedProps(texture: THREE.Texture): Partial<THREE.MeshPhysicalMaterialParameters> {
  return {
    emissiveMap: texture,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0.82,
    color: new THREE.Color("#4a4a4a"),
  };
}

/**
 * How a finish is built as an object: how thick the sticker is, and whether
 * it grows a short pile of fibres (drawn as stacked "shells" above the face).
 */
export type FinishBody = { layers: number; gap: number; edge: string; fuzz?: { shells: number; length: number; repeat: number } };
export function finishBody(finish: Finish): FinishBody {
  switch (finish) {
    case "foam":
      return { layers: 14, gap: 0.0055, edge: "#f7f3ea" };
    case "flock":
      return { layers: 6, gap: 0.004, edge: "#f4efe3", fuzz: { shells: 6, length: 0.012, repeat: 5 } };
    case "fleece":
      return { layers: 6, gap: 0.004, edge: "#f4efe3", fuzz: { shells: 10, length: 0.03, repeat: 3.2 } };
    default:
      return { layers: 6, gap: 0.004, edge: "#f4efe3" };
  }
}

/** Finishes whose pattern is cut into the art at its own size (holes, loops). */
export const SURFACE_FINISHES = ["perforated", "mesh", "knit"] as const;
export const SURFACE_NORMAL_SCALE: Partial<Record<Finish, number>> = { perforated: 0.8, mesh: 1.1, knit: 1.6 };

function proceduralProps(
  finish: Finish,
  maps: Maps,
): Partial<THREE.MeshPhysicalMaterialParameters> {
  switch (finish) {
    case "glossy":
      return { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.9 };
    case "matte":
      return { roughness: 0.9, normalMap: tiled(maps.grain, 3), normalScale: new THREE.Vector2(0.15, 0.15) };
    case "holo":
      // Whole image becomes foil (Tejas, 9 Dec). Done in the shader so the
      // rainbow shifts as the sticker tilts.
      return {
        metalness: 0.6,
        roughness: 0.22,
        envMapIntensity: 1.3,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        onBeforeCompile: holoShader,
        customProgramCacheKey: () => "holo-v3",
      } as Partial<THREE.MeshPhysicalMaterialParameters>;
    case "glitter":
      return {
        metalness: 0.7,
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        normalMap: tiled(maps.speckle, 10),
        normalScale: new THREE.Vector2(1.2, 1.2),
      };
    case "chrome":
      return { metalness: 1, roughness: 0.07, clearcoat: 0.5 };
    case "paper":
      return {
        roughness: 0.97,
        normalMap: tiled(maps.grain, 5),
        normalScale: new THREE.Vector2(0.35, 0.35),
      };
    case "crumpled":
      return {
        roughness: 0.22,
        clearcoat: 0.8,
        clearcoatRoughness: 0.12,
        normalMap: tiled(maps.crease, 1),
        normalScale: new THREE.Vector2(1.3, 1.3),
      };
    case "comic":
    case "stamp":
      return {
        roughness: 0.95,
        normalMap: tiled(maps.grain, 4),
        normalScale: new THREE.Vector2(0.25, 0.25),
      };
    // ----- Materials added 10 Dec (ideas from the Lightrails study, our own maps)
    case "foil":
      // Metallic foil with the art's colour, hand-pressed dents and a gloss coat
      return {
        metalness: 0.75,
        roughness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.4,
        normalMap: tiled(maps.dent, 2.2),
        normalScale: new THREE.Vector2(0.32, 0.32),
      };
    case "flock":
      // Velvet pile: no gloss at all, the glow comes from the fibre edges (sheen)
      return {
        roughness: 1,
        sheen: 1,
        sheenRoughness: 0.32,
        sheenColor: new THREE.Color("#ffffff"),
        normalMap: tiled(maps.fibre, 18),
        normalScale: new THREE.Vector2(0.45, 0.45),
      };
    case "perforated":
      // Window vinyl: glossy film, holes come from the surface recipe
      return { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12 };
    case "foam":
      return {
        roughness: 0.94,
        sheen: 0.4,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color("#ffffff"),
        normalMap: tiled(maps.pore, 4),
        normalScale: new THREE.Vector2(0.7, 0.7),
      };
    case "satin":
      // Floss that shines along the thread: anisotropic highlight plus sheen
      return {
        roughness: 0.34,
        metalness: 0.12,
        anisotropy: 0.75,
        anisotropyRotation: Math.PI / 4,
        sheen: 0.7,
        sheenRoughness: 0.25,
        sheenColor: new THREE.Color("#ffffff"),
        clearcoat: 0.18,
        clearcoatRoughness: 0.32,
        normalMap: tiled(maps.satin, 1.1),
        normalScale: new THREE.Vector2(1.4, 1.4),
      };
    case "fleece":
      return {
        roughness: 1,
        sheen: 0.9,
        sheenRoughness: 0.95,
        sheenColor: new THREE.Color("#ffffff"),
        normalMap: tiled(maps.fleece, 8),
        normalScale: new THREE.Vector2(0.9, 0.9),
      };
    case "mesh":
      // Shiny polyester thread; the holes and threads come from the surface recipe
      return { roughness: 0.55, sheen: 0.9, sheenRoughness: 0.35, sheenColor: new THREE.Color("#ffffff"), clearcoat: 0.15 };
    case "knit":
      return { roughness: 0.9, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color("#ffffff") };
    case "fabric":
    case "stitch":
      return {
        roughness: 1,
        sheen: 0.35,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color("#ffffff"),
        normalMap: tiled(maps.weave, 10),
        normalScale: new THREE.Vector2(0.9, 0.9),
      };
  }
}

const HOLO_GLSL = /* glsl */ `
#include <normal_fragment_maps>
{
  // Full-image foil: the art itself is the foil. Its own light and dark
  // decide where each colour of the rainbow sits, so the foil follows the
  // shapes and shading of the image; tilting shifts the whole spectrum.
  vec3 base = diffuseColor.rgb;
  float L = dot(base, vec3(0.299, 0.587, 0.114));
  vec3 V = normalize(vViewPosition);
  float facing = dot(normal, V);
  vec2 huv = vMapUv;
  // Fine diffraction grain, far smaller than the art's detail
  float grain = fract(sin(dot(floor(huv * 1400.0), vec2(12.9898, 78.233))) * 43758.5453);
  float phase = L * 2.2 + facing * 1.5 + normal.x * 1.3 + normal.y * 0.9 + (huv.x * 0.6 + huv.y * 0.3) + grain * 0.05;
  vec3 rb = clamp(abs(mod(fract(phase) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  // Foil brightness follows the art's tones; deep shadows stay dark
  vec3 foil = mix(vec3(0.9), rb, 0.65) * (0.38 + 0.8 * smoothstep(0.02, 0.9, L));
  // A little of the art's own colour so the image still reads
  vec3 tinted = mix(foil, foil * base * 1.6, 0.25);
  diffuseColor.rgb = clamp(tinted, 0.0, 1.0);
}
`;

/** Patches MeshPhysicalMaterial with the holo foil layer stack. */
function holoShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", HOLO_GLSL);
}
