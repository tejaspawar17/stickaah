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
import { filmNormal, peelNormal, dentNormal, fibreNormal, fleeceNormal, poreNormal, satinNormal, strandMask } from "@/lib/material-tiles";

type Maps = ReturnType<typeof makeMaps>;
function makeMaps() {
  return {
    peel: peelNormal(),
    film: filmNormal(),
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
export const BAKED_FINISHES: Finish[] = ["paper", "stamp", "stitch", "crumpled", "comic"];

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
    case "knit":
      // loose wool hairs: alpha comes from the stitch maker's hair map (repeat unused)
      return { layers: 6, gap: 0.004, edge: "#f4efe3", fuzz: { shells: 6, length: 0.008, repeat: 1 } };
    case "fleece":
      return { layers: 6, gap: 0.004, edge: "#f4efe3", fuzz: { shells: 10, length: 0.03, repeat: 3.2 } };
    default:
      return { layers: 6, gap: 0.004, edge: "#f4efe3" };
  }
}

/** Finishes whose pattern is cut into the art at its own size (holes, loops). */
export const SURFACE_FINISHES = ["perforated", "mesh", "knit"] as const;
export const SURFACE_NORMAL_SCALE: Partial<Record<Finish, number>> = { perforated: 0.8, mesh: 1.1, knit: 1 };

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
      // Whole sheet is holographic film (Tejas, 9-10 Dec); see HOLO_FILM_GLSL.
      return {
        // Silver film under see-through ink: metal tinted by the art
        metalness: 0.85,
        roughness: 0.16,
        envMapIntensity: 1.1,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        onBeforeCompile: holoShader,
        customProgramCacheKey: () => "holo-film-v2",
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
      // Matte uncoated paper (Tejas, 13 Dec: "matte finish not glossy"): no
      // specular glints, soft light only
      return {
        roughness: 1,
        specularIntensity: 0,
        envMapIntensity: 0.4,
        normalMap: tiled(maps.grain, 4),
        normalScale: new THREE.Vector2(0.25, 0.25),
      };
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
      // Knitted wool: art colour + knit normal/shade maps; roughness from the Sampler wool (~0.89), soft fuzz sheen
      return { roughness: 0.89, metalness: 0, sheen: 0.3, sheenRoughness: 0.8, sheenColor: new THREE.Color("#ffffff") };
    case "fabric":
      // Embroidery: thread colour + the stitch maker's normal and shade maps,
      // lit only by the 3D light (matched to Tejas's Stager render, 12 Dec)
      return { roughness: 0.83, metalness: 0, envMapIntensity: 1 };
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
`;

/**
 * Holographic film, built the way the real thing works (Tejas, 10 Dec):
 * a silver film embossed with a microscopic diffraction grating, printed
 * with see-through inks. The grating splits each light into its spectrum,
 * so the colour at a point depends on where the light is, where you look
 * from and which way the grating runs there. White areas show the pure
 * rainbow; inks tint it; dark inks hide it.
 *   λ = d · |(L + V) · g| / m     (grating equation, orders m = 1, 2)
 * The grating direction swirls slowly across the sheet with fine random
 * micro-cells, like rainbow holo vinyl (no big triangle facets).
 */
const HOLO_FILM_GLSL = /* glsl */ `
{
  vec3 V = normalize(vViewPosition);
  vec3 N = normal;
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec2 dux = dFdx(vMapUv), duy = dFdy(vMapUv);
  vec3 T = dpx * duy.y - dpy * dux.y;
  T = normalize(T - N * dot(N, T) + vec3(1e-6));
  vec3 B = cross(N, T);
  vec2 uv = vMapUv;
  float ang;
  float tight = 0.09; // how far off the plane of diffraction light still shows
  if (uHoloFilm == 1) {
    // Shattered glass: irregular shards (Voronoi cells), one direction each
    vec2 p = uv * 14.0;
    vec2 ip = floor(p);
    float best = 9.0; vec2 id = vec2(0.0);
    for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
      vec2 o = ip + vec2(float(xx), float(yy));
      vec2 h = fract(sin(vec2(dot(o, vec2(127.1, 311.7)), dot(o, vec2(269.5, 183.3)))) * 43758.5453);
      float dd = length(o + h - p);
      if (dd < best) { best = dd; id = o; }
    }
    ang = fract(sin(dot(id, vec2(41.3, 289.1))) * 15731.7) * 6.2832;
    tight = 0.06;
  } else {
    // Rainbow: slow swirl of grating directions plus fine micro-cells
    float swirl = sin(uv.x * 5.3 + sin(uv.y * 3.7) * 1.9) * 1.4 + cos(uv.y * 4.6 - uv.x * 2.9) * 1.2;
    vec2 cell = floor(uv * 520.0);
    float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
    ang = swirl + (rnd - 0.5) * 0.14;
  }
  vec3 g = T * cos(ang) + B * sin(ang);
  vec3 gp = cross(N, g);
  const float d = 1.55; // grating period, micrometres
  vec3 lights[6];
  lights[0] = vec3(-0.29, 0.29, 0.91);
  lights[1] = vec3(0.0, 0.93, 0.37);
  lights[2] = vec3(-0.93, 0.0, 0.37);
  lights[3] = vec3(0.93, 0.0, 0.37);
  lights[4] = vec3(0.0, -0.8, 0.6);
  lights[5] = vec3(0.35, 0.55, 0.76);
  vec3 spec = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 Li = normalize((viewMatrix * vec4(lights[i], 0.0)).xyz);
    if (dot(Li, N) <= 0.0) continue;
    vec3 Hs = Li + V;
    float sAlong = abs(dot(Hs, g));
    float sAcross = dot(Hs, gp);
    float spread = exp(-sAcross * sAcross / tight);
    for (int m = 1; m <= 2; m++) {
      float l = d * sAlong / float(m) * 1000.0;
      vec3 c = vec3(
        exp(-pow((l - 605.0) / 48.0, 2.0)) + 0.3 * exp(-pow((l - 425.0) / 28.0, 2.0)),
        exp(-pow((l - 540.0) / 45.0, 2.0)),
        exp(-pow((l - 455.0) / 35.0, 2.0)));
      spec += c * spread / float(m);
    }
  }
  // Inks are filters over the foil
  vec3 ink = diffuseColor.rgb;
  outgoingLight += spec * ink * 0.5 * (1.0 - holoWhite);
}
#include <opaque_fragment>
`;

/** Patches MeshPhysicalMaterial with the holo foil layer stack. */
/**
 * Holo options shared by every holo material (set from the scene):
 * which film, and the white-ink mask (R = white ink under the print).
 */
export const HOLO_UNIFORMS = {
  uHoloFilm: { value: 0 },
  uWhiteMask: { value: null as THREE.Texture | null },
  uHasWhite: { value: 0 },
};

function holoShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, HOLO_UNIFORMS);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nuniform int uHoloFilm;\nuniform sampler2D uWhiteMask;\nuniform float uHasWhite;",
    )
    .replace(
      "#include <metalnessmap_fragment>",
      // White ink hides the film: plain printed paper there
      "#include <metalnessmap_fragment>\nfloat holoWhite = uHasWhite > 0.5 ? texture2D(uWhiteMask, vMapUv).r : 0.0;\nmetalnessFactor *= 1.0 - holoWhite;\nroughnessFactor = mix(roughnessFactor, 0.55, holoWhite);",
    )
    .replace("#include <normal_fragment_maps>", HOLO_GLSL)
    .replace("#include <opaque_fragment>", HOLO_FILM_GLSL);
}

/**
 * Glossy "Textured film" (Tejas's ref, 13 Dec): textured gloss vinyl. A satin
 * print under a clear film whose surface is hammered "orange peel" with slow
 * waves, so the studio light breaks into soft glint patches. Real light only.
 */
export function texturedFilmProps(maps: Maps): Partial<THREE.MeshPhysicalMaterialParameters> {
  return {
    roughness: 0.5,
    metalness: 0,
    specularIntensity: 0.3,
    normalMap: tiled(maps.peel, 5),
    normalScale: new THREE.Vector2(0.8, 0.8),
    clearcoat: 1,
    clearcoatRoughness: 0.32,
    clearcoatNormalMap: maps.film,
    clearcoatNormalScale: new THREE.Vector2(1, 1),
    ior: 1.5,
    envMapIntensity: 1.2,
  };
}
