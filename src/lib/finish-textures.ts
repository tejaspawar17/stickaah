import type { Finish } from "./editor-store";

/**
 * Photoshop-mockup and Substance-style texture sets per finish.
 * Files live in public/textures and are CC0 scans (see public/textures/CREDITS.md).
 * Any file that is missing is skipped, and the finish falls back to the
 * procedural maps in procedural-maps.ts.
 */
export type TextureSet = {
  /** Photo layer blended over the art, like a mockup texture layer. */
  overlay?: { src: string; blend: GlobalCompositeOperation; opacity: number; tile: number };
  /** Height map that warps the art, like Photoshop's Displace filter. */
  displace?: { src: string; strength: number; tile: number };
  /** Physical maps for the 3D material. */
  normal?: { src: string; tile: number; scale: number };
  roughness?: { src: string; tile: number };
};

export const TEXTURE_SETS: Partial<Record<Finish, TextureSet>> = {
  fabric: {
    overlay: { src: "/textures/fabric_diff.jpg", blend: "overlay", opacity: 1, tile: 1.5 },
    displace: { src: "/textures/fabric_disp.jpg", strength: 4, tile: 1.5 },
    normal: { src: "/textures/fabric_nor.jpg", tile: 1.5, scale: 2 },
    roughness: { src: "/textures/fabric_rough.jpg", tile: 1.5 },
  },
  paper: {
    overlay: { src: "/textures/paper_diff.jpg", blend: "multiply", opacity: 0.7, tile: 1 },
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.6 },
  },
  stamp: {
    overlay: { src: "/textures/paper_diff.jpg", blend: "multiply", opacity: 0.45, tile: 1 },
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.5 },
  },
  crumpled: {
    overlay: { src: "/textures/crumpled_diff.jpg", blend: "soft-light", opacity: 0.8, tile: 1 },
    displace: { src: "/textures/crumpled_disp.jpg", strength: 7, tile: 1 },
    normal: { src: "/textures/crumpled_nor.jpg", tile: 1, scale: 1.4 },
    roughness: { src: "/textures/crumpled_rough.jpg", tile: 1 },
  },
  holo: {
    normal: { src: "/textures/foil_nor.jpg", tile: 1, scale: 0.35 },
  },
  matte: {
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.2 },
  },
};

const cache = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads an image once; resolves null when the file is missing. */
export function loadImage(src: string) {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    cache.set(src, p);
  }
  return p;
}
