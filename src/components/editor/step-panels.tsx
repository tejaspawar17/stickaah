"use client";

import {
  Box,
  Download,
  ImagePlus,
  Scissors,
  Sparkles,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, PanelSection } from "@/components/ui/panel";
import { Slider } from "@/components/ui/slider";
import {
  FINISHES,
  OBJECTS,
  useEditor,
  type BombObject,
  type Finish,
  type Step,
} from "@/lib/editor-store";

export const STEP_META: Record<Step, { label: string; icon: LucideIcon }> = {
  upload: { label: "Upload", icon: Upload },
  cut: { label: "Cut", icon: Scissors },
  finish: { label: "Finish", icon: Sparkles },
  bomb: { label: "Bomb", icon: Box },
  export: { label: "Export", icon: Download },
};

const FINISH_LABEL: Record<Finish, string> = {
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

export function StepPanel({ step }: { step: Step }) {
  switch (step) {
    case "upload":
      return <UploadPanel />;
    case "cut":
      return <CutPanel />;
    case "finish":
      return <FinishPanel />;
    case "bomb":
      return <BombPanel />;
    case "export":
      return <ExportPanel />;
  }
}

function UploadPanel() {
  return (
    <PanelSection title="Your art" hint="PNG, JPG, HEIC, WebP">
      <button
        type="button"
        className="flex flex-col items-center gap-2 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-surface-sunken px-4 py-8 text-center text-sm text-muted transition-colors hover:border-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <ImagePlus className="size-6" aria-hidden />
        <span className="font-medium text-foreground">Drop an image or tap to upload</span>
        <span className="text-xs">Background removal runs on your device</span>
      </button>
      <p className="text-xs text-subtle">
        Uploading arrives in the next build. The sample sticker is loaded for now.
      </p>
    </PanelSection>
  );
}

function CutPanel() {
  const { borderMm, smoothing, setBorderMm, setSmoothing } = useEditor();
  return (
    <>
      <PanelSection title="Border" hint={`${borderMm} mm`}>
        <Slider
          aria-label="Border width"
          min={2}
          max={12}
          step={1}
          value={[borderMm]}
          onValueChange={([v]) => setBorderMm(v)}
        />
      </PanelSection>
      <PanelSection title="Smoothing" hint={`${smoothing}%`}>
        <Slider
          aria-label="Outline smoothing"
          min={0}
          max={100}
          step={5}
          value={[smoothing]}
          onValueChange={([v]) => setSmoothing(v)}
        />
      </PanelSection>
    </>
  );
}

function FinishPanel() {
  const { finish, setFinish } = useEditor();
  return (
    <PanelSection title="Finish" hint="Move your cursor over the sticker">
      <div className="grid grid-cols-3 gap-2">
        {FINISHES.map((f) => (
          <Chip key={f} active={finish === f} onClick={() => setFinish(f)}>
            <span
              aria-hidden
              className="aspect-square w-full rounded-[var(--radius-sm)]"
              style={{ background: FINISH_SWATCH[f] }}
            />
            {FINISH_LABEL[f]}
          </Chip>
        ))}
      </div>
    </PanelSection>
  );
}

function BombPanel() {
  const { object, setObject } = useEditor();
  return (
    <PanelSection title="Object" hint="3D arrives in step 3">
      <div className="grid grid-cols-2 gap-2">
        {OBJECTS.map((o) => (
          <Chip key={o} active={object === o} onClick={() => setObject(o)}>
            <span aria-hidden className="text-3xl leading-none">
              {OBJECT_META[o].emoji}
            </span>
            {OBJECT_META[o].label}
          </Chip>
        ))}
      </div>
    </PanelSection>
  );
}

function ExportPanel() {
  const items = [
    ["Print-ready PNG", "300 DPI, transparent"],
    ["PDF with cut line", "For print shops and cutters"],
    ["Cut line SVG", "Cricut, Silhouette"],
    ["3D model", "GLB for Blender, Spline"],
    ["Instagram story", "1080 × 1920 image or clip"],
  ];
  return (
    <PanelSection title="Download" hint="Coming in step 3">
      <div className="flex flex-col gap-2">
        {items.map(([title, sub]) => (
          <Button key={title} variant="secondary" className="h-auto justify-between py-3" disabled>
            <span className="text-left">
              <span className="block">{title}</span>
              <span className="block text-xs font-normal text-muted">{sub}</span>
            </span>
            <Download aria-hidden />
          </Button>
        ))}
      </div>
    </PanelSection>
  );
}

export { FINISH_LABEL };
