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

type Maps = ReturnType<typeof makeMaps>;
function makeMaps() {
  return {
    weave: weaveNormal(),
    crease: creaseNormal(),
    speckle: speckleNormal(),
    grain: speckleNormal(256, 11),
    stitch: stitchNormal(),
    swirl: swirlMap(),
  };
}

export type Scans = { normal?: THREE.Texture; normalScale?: number; roughness?: THREE.Texture };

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
    ]).then(([normal, roughness]) => {
      if (!cancelled) setScans({ normal, normalScale: set?.normal?.scale, roughness });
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
  return base;
}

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
      // Reference recipe: rainbow gradient on Multiply over the art, plus a
      // prism facet pattern on Color Burn at 20%. Done in the shader so the
      // rainbow shifts as the sticker tilts.
      return {
        metalness: 0.25,
        roughness: 0.16,
        envMapIntensity: 1.6,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        onBeforeCompile: holoShader,
        customProgramCacheKey: () => "holo-v2",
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
        color: new THREE.Color("#f2e4c4"),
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
    case "stamp":
      return {
        roughness: 0.95,
        normalMap: tiled(maps.grain, 4),
        normalScale: new THREE.Vector2(0.25, 0.25),
      };
    case "fabric":
      return {
        roughness: 1,
        sheen: 1,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color("#ffffff"),
        normalMap: tiled(maps.weave, 10),
        normalScale: new THREE.Vector2(0.9, 0.9),
      };
  }
}

const HOLO_GLSL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 V = normalize(vViewPosition);
  float facing = dot(normal, V);
  vec2 huv = vMapUv;
  vec2 cuv = huv * 34.0;
  vec2 cell = floor(cuv);
  vec2 f = fract(cuv);
  float tri = step(f.x, f.y);
  float facet = fract(sin(dot(cell + tri * 7.13, vec2(12.9898, 78.233))) * 43758.5453);
  float hue = fract(facing * 1.4 + huv.x * 0.9 + huv.y * 0.45 + facet * 0.08 + normal.x * 0.9 + normal.y * 0.6);
  vec3 rainbow = clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  rainbow = mix(vec3(1.0), rainbow, 0.75);
  vec3 base = diffuseColor.rgb;
  vec3 mult = base * rainbow;
  vec3 burn = clamp(1.0 - (1.0 - mult) / (0.55 + 0.45 * facet), 0.0, 1.0);
  vec3 holo = mix(mult, burn, 0.2);
  // Foil shows most through white and pale ink, least through saturated ink
  float sat = max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b));
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(base, holo, mix(0.95, 0.5, sat) * (0.55 + 0.45 * lum));
  // Foil glint: the rainbow brightens where the surface faces the light band
  float glint = pow(clamp(1.0 - abs(fract(hue * 2.0 + facing) - 0.5) * 2.0, 0.0, 1.0), 6.0);
  vec3 pure = clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  diffuseColor.rgb += pure * glint * 0.18 * (0.6 + 0.4 * lum);
}
`;

/** Patches MeshPhysicalMaterial with the holo foil layer stack. */
function holoShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", HOLO_GLSL);
}
