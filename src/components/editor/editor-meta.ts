/** Labels and swatches for finishes and objects. */
import {
  type BombObject,
  type Finish,
} from "@/lib/editor-store";

export const FINISH_LABEL: Record<Finish, string> = {
  glossy: "Glossy",
  matte: "Matte",
  holo: "Holo foil",
  glitter: "Glitter",
  chrome: "Chrome",
  paper: "Vintage paper",
  crumpled: "Crumpled",
  stamp: "Stamp",
  fabric: "Embroidery",
  stitch: "Stitches",
  foil: "Foil",
  flock: "Flock",
  perforated: "Perforated",
  comic: "Comic print",
  foam: "Foam",
  satin: "Satin",
  fleece: "Fleece",
  mesh: "Mesh",
  knit: "Knit",
};

export const FINISH_SWATCH: Record<Finish, string> = {
  glossy: "linear-gradient(135deg, #ff5fa2, #ffc2dc 45%, #ff5fa2)",
  matte: "#d9567f",
  holo: "conic-gradient(#ff5fa2, #ffd23f, #3ddc84, #2f5bff, #b26bff, #ff5fa2)",
  glitter:
    "radial-gradient(circle, #fff 0.8px, transparent 1.4px) 0 0 / 5px 5px, #b26bff",
  chrome: "linear-gradient(120deg, #6b6b72, #f4f3ef 45%, #8a8a92 60%, #e6e6ea)",
  paper: "#efe4c8",
  crumpled:
    "repeating-linear-gradient(37deg, #c33 0 2px, #ff4b33 2px 12px)",
  stamp:
    "radial-gradient(circle at 50% 0, transparent 3px, #d4ff3a 3.5px) 0 0 / 8px 100%",
  fabric:
    "repeating-linear-gradient(45deg, #2f5bff 0 2px, #4b72ff 2px 4px)",
  stitch:
    "repeating-linear-gradient(90deg, #8a5cff 0 3px, #a98bff 3px 6px), #8a5cff",
  foil: "linear-gradient(120deg, #b08a2e, #fff1b8 42%, #c79b34 58%, #f6dc8a)",
  flock: "radial-gradient(circle at 35% 30%, #ff7ab0, #b0175a 75%)",
  perforated:
    "radial-gradient(circle, #1a1a1a 1.4px, transparent 1.8px) 0 0 / 6px 6px, #ffd23f",
  comic: "radial-gradient(circle, #161616 1.3px, transparent 1.7px) 0 0 / 5px 5px, #f3f1ec",
  foam: "radial-gradient(circle, rgb(0 0 0 / 0.18) 1px, transparent 1.6px) 0 0 / 5px 5px, #ff9a3d",
  satin: "linear-gradient(115deg, #2bb5a8, #b9f3ea 40%, #2bb5a8 60%, #8ae6da)",
  fleece: "radial-gradient(circle, #ffffff66 1px, transparent 2px) 0 0 / 4px 4px, #9a8cff",
  mesh: "radial-gradient(circle, #0e0f0c 2px, transparent 2.6px) 0 0 / 8px 8px, #3d7bff",
  knit: "repeating-linear-gradient(90deg, #e2553f 0 3px, #f07a63 3px 6px)",
};

export const OBJECT_META: Record<BombObject, { label: string; emoji: string }> = {
  cone: { label: "Traffic cone", emoji: "🚧" },
  lime: { label: "Lime", emoji: "🍋" },
  "drain-cleaner": { label: "Drain cleaner", emoji: "🧴" },
  stone: { label: "Stone", emoji: "🪨" },
  barrier: { label: "Concrete barrier", emoji: "🧱" },
  jerrycan: { label: "Jerrycan", emoji: "🛢️" },
};

