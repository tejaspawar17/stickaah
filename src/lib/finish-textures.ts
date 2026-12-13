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
  /** Ambient occlusion baked in Blender: darkens pores, creases and fibre roots. */
  ao?: { src: string; tile: number; intensity: number };
};

export const TEXTURE_SETS: Partial<Record<Finish, TextureSet>> = {
  // fabric (Embroidery): no scans, its maps come from the stitch maker (embroidery-maker.ts)
  stitch: {
    normal: { src: "/textures/fabric/twill_nor.jpg", tile: 10, scale: 0.5 },
    roughness: { src: "/textures/fabric_rough.jpg", tile: 1.5 },
  },
  paper: {
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.6 },
  },
  stamp: {
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.5 },
  },
  crumpled: {
    // TextureCan Paper 0004 (CC0): soft facets and a few sharp creases
    displace: { src: "/textures/paper/vinyl_height.jpg", strength: 6, tile: 1 },
    normal: { src: "/textures/paper/vinyl_nor.jpg", tile: 1, scale: 0.6 },
    roughness: { src: "/textures/crumpled_rough.jpg", tile: 1 },
  },
  matte: {
    normal: { src: "/textures/paper_nor.jpg", tile: 1, scale: 0.2 },
  },
  // Baked in Blender (Cycles) on Tejas's PC, 10 Dec: public/textures/bakes
  foam: {
    normal: { src: "/textures/bakes/foam_normal.jpg", tile: 2.5, scale: 1 },
    ao: { src: "/textures/bakes/foam_shade.jpg", tile: 2.5, intensity: 1 },
  },
  foil: {
    normal: { src: "/textures/bakes/foil_normal.jpg", tile: 1.3, scale: 0.35 },
  },
  satin: {
    normal: { src: "/textures/fabric/satin_nor.jpg", tile: 5, scale: 0.8 },
  },
};

/**
 * Licensed paper scans (Kmixc Paper Textures Vol. 01): allowed on websites,
 * but the files may not be shared, so they are not in this public repo.
 * They are served from Tejas's Vercel Blob store "stickaah-paper-scans"
 * (free Hobby tier, CORS open). NEXT_PUBLIC_PAPER_SCANS_URL overrides it,
 * e.g. "/textures/licensed" for a local git-ignored copy.
 */
const PAPER_BASE = process.env.NEXT_PUBLIC_PAPER_SCANS_URL ?? "https://ldyov6s2hghjlkzk.public.blob.vercel-storage.com";
export const PAPER_SCANS = {
  comic: `${PAPER_BASE}/kmixc-paper-7.jpg`,
  stamp: `${PAPER_BASE}/kmixc-paper-20.jpg`,
};

const cache = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads an image once; resolves null when the file is missing. */
export function loadImage(src: string) {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      // Hosted outside the app (licensed scans): needed to read their pixels
      if (/^https?:/.test(src)) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    cache.set(src, p);
  }
  return p;
}
