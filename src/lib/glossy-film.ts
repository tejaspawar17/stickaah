/**
 * Glossy looks. "Smooth" is the plain gloss vinyl; the other two are Tejas's
 * Blender materials (Glossy Sticker with texture.blend, 14 Dec).
 */
export const GLOSSY_FILMS = ["smooth", "pebbled", "pebbled-black"] as const;
export type GlossyFilm = (typeof GLOSSY_FILMS)[number];
export const GLOSSY_FILM_LABEL: Record<GlossyFilm, string> = {
  smooth: "Smooth",
  pebbled: "Pebbled",
  "pebbled-black": "Pebbled, black border",
};
