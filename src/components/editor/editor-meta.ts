/** Labels, icons and swatches for steps, finishes and objects. */
import { CubeIcon, DownloadSimpleIcon, ScissorsIcon, SparkleIcon, UploadSimpleIcon, type Icon } from "@phosphor-icons/react";
import {
  type BombObject,
  type Finish,
  type Step,
} from "@/lib/editor-store";

export const STEP_META: Record<Step, { label: string; icon: Icon }> = {
  upload: { label: "Upload", icon: UploadSimpleIcon },
  cut: { label: "Cut", icon: ScissorsIcon },
  finish: { label: "Finish", icon: SparkleIcon },
  bomb: { label: "Bomb", icon: CubeIcon },
  export: { label: "Export", icon: DownloadSimpleIcon },
};

export const FINISH_LABEL: Record<Finish, string> = {
  glossy: "Glossy",
  matte: "Matte",
  holo: "Holo foil",
  glitter: "Glitter",
  chrome: "Chrome",
  paper: "Vintage paper",
  crumpled: "Crumpled",
  stamp: "Stamp",
  fabric: "Fabric patch",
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
};

export const OBJECT_META: Record<BombObject, { label: string; emoji: string }> = {
  "soda-can": { label: "Soda can", emoji: "🥫" },
  lemon: { label: "Lemon", emoji: "🍋" },
  "traffic-cone": { label: "Traffic cone", emoji: "🚧" },
  "floppy-disk": { label: "Floppy disk", emoji: "💾" },
};
