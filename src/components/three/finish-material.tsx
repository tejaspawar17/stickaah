"use client";

import * as React from "react";
import * as THREE from "three";
import type { Finish } from "@/lib/editor-store";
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
): Partial<THREE.MeshPhysicalMaterialParameters> {
  switch (finish) {
    case "glossy":
      return { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 };
    case "matte":
      return { roughness: 0.9, normalMap: tiled(maps.grain, 3), normalScale: new THREE.Vector2(0.15, 0.15) };
    case "holo":
      return {
        metalness: 0.45,
        roughness: 0.12,
        envMapIntensity: 2.2,
        iridescence: 1,
        iridescenceIOR: 1.9,
        iridescenceThicknessRange: [100, 1100],
        iridescenceThicknessMap: maps.swirl,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      };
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
