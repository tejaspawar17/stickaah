"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { RadioGroup as RadioPrimitive, Switch as SwitchPrimitive } from "radix-ui";
import {
  ArrowCounterClockwiseIcon,
  PlusIcon,
  ShuffleIcon,
  CubeIcon,
  DownloadSimpleIcon,
  DropIcon,
  ImageSquareIcon,
  ScissorsIcon,
  SlidersHorizontalIcon,
  XIcon,
  type Icon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import { useSpring } from "@/lib/design-tokens";
import { downloadBlob, useHq } from "@/lib/hq-render";
import { SPIN_SECONDS, SPIN_TURNS, TILT_LOOP_SECONDS, VIDEO_SIZES, useVideo, type VideoSize } from "@/lib/video-export";
import { GLOSSY_FILMS, GLOSSY_FILM_LABEL, type GlossyFilm } from "@/lib/glossy-film";
import { HOLO_FILMS, HOLO_FILM_LABEL, HOLO_WHITES, HOLO_WHITE_LABEL, holoPrintFiles, type HoloFilm, type HoloWhite } from "@/lib/holo-print";
import { STAMP_STYLES, STAMP_STYLE_LABEL, type StampStyle } from "@/lib/stamp-recipe";
import { FINISHES, FINISH_GROUPS, OBJECTS, DEFAULTS, SIZE_PRESETS, SIZE_RANGE, useCut, useEditor, type BombObject, type Finish } from "@/lib/editor-store";
import { FINISH_LABEL, FINISH_SWATCH, OBJECT_META } from "@/components/editor/editor-meta";
import { cn } from "@/lib/utils";
import { CUT_SHAPES, CUT_SHAPE_LABEL, drawSticker, type CutShape } from "@/lib/sticker-art";
import { cutLineSvg } from "@/lib/die-cut";
import { loadImage } from "@/lib/finish-textures";
import { FloatingWindow } from "./floating-window";

/*
 * The Endless Tools workflow: the main functions sit in a dock at the
 * bottom. Each one opens an editable tool window; several can be open at
 * once, and each can be dragged or closed. Phones show one at a time as a
 * sheet above the dock.
 */

export type ToolId = "art" | "finish" | "adjust" | "cut" | "object" | "export";

export const TOOLS: { id: ToolId; label: string; icon: Icon; key: string }[] = [
  { id: "art", label: "Art", icon: ImageSquareIcon, key: "U" },
  { id: "finish", label: "Finish", icon: DropIcon, key: "F" },
  { id: "adjust", label: "Adjust", icon: SlidersHorizontalIcon, key: "D" },
  { id: "cut", label: "Cut", icon: ScissorsIcon, key: "C" },
  { id: "object", label: "Objects", icon: CubeIcon, key: "O" },
  { id: "export", label: "Export", icon: DownloadSimpleIcon, key: "S" },
];

/* ---------- Dock ---------- */

export function Dock({ open, onToggle }: { open: Set<ToolId>; onToggle: (id: ToolId) => void }) {
  const snappy = useSpring("snappy");
  return (
    <nav aria-label="Tools" className="glass-thick flex items-center gap-1 rounded-[var(--radius-bar)] p-1">
      {TOOLS.map((t, i) => {
        const active = open.has(t.id);
        const isExport = t.id === "export";
        return (
          <React.Fragment key={t.id}>
            {isExport && <span aria-hidden className="mx-0.5 h-6 w-px bg-hairline" />}
            <Tooltip label={t.label} shortcut={[t.key]} side="top">
              <button
                type="button"
                aria-label={t.label}
                aria-pressed={active}
                onClick={() => onToggle(t.id)}
                className={cn(
                  "relative flex h-11 min-w-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] px-2.5 text-caption text-muted transition-[color,transform] duration-200 outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.94] sm:min-w-16 [&_svg]:size-5",
                  active && "text-foreground",
                  isExport && "text-accent-foreground",
                )}
              >
                {active && !isExport && (
                  <motion.span layoutId={`dock-${t.id}`} transition={snappy} className="absolute inset-0 rounded-[inherit] bg-[var(--surface-selected)] shadow-[inset_0_0_0_1px_var(--border-hairline)]" />
                )}
                {isExport && <span className="absolute inset-0 rounded-[inherit] bg-accent" />}
                <t.icon className="relative" weight={active && !isExport ? "regular" : undefined} />
                <span className="relative hidden leading-none sm:block">{t.label}</span>
                {/* key hint for the first five tools on desktop */}
                <span className="sr-only">{i + 1}</span>
              </button>
            </Tooltip>
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* ---------- Tool bodies ---------- */

function Section({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {label && <div className="text-caption text-subtle">{label}</div>}
      {children}
    </div>
  );
}

function ArtTool({ onAddArt }: { onAddArt: () => void }) {
  const { artSrc, artName, resetArt } = useEditor();
  const custom = artSrc.startsWith("blob:");
  return (
    <div className="flex flex-col gap-3">
      <div className="canvas-grid relative grid h-36 place-items-center overflow-hidden rounded-[var(--radius-md)] bg-surface-field shadow-[inset_0_0_0_1px_var(--border-hairline)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URLs and a small local sample */}
        <img src={artSrc} alt="" className="relative max-h-28 max-w-[80%] object-contain" />
      </div>
      <div className="flex items-center justify-between gap-2 text-caption">
        <span className="truncate text-foreground">{artName}</span>
        {custom && (
          <button type="button" onClick={resetArt} className="shrink-0 text-subtle underline-offset-2 hover:text-foreground hover:underline">
            Use the sample
          </button>
        )}
      </div>
      <Button size="sm" className="w-full" onClick={onAddArt}>
        <ImageSquareIcon /> Upload image
      </Button>
      <p className="text-caption text-subtle">PNG, JPG or WebP up to 15 MB. You can also drop an image anywhere.</p>
    </div>
  );
}

function FinishTile({ finish }: { finish: Finish }) {
  const n = FINISHES.indexOf(finish) + 1;
  return (
    <RadioPrimitive.Item
      value={finish}
      title={n <= 9 ? `${FINISH_LABEL[finish]} (${n})` : FINISH_LABEL[finish]}
      className="group/tile flex cursor-pointer flex-col items-center gap-1.5 rounded-[var(--radius-md)] p-1.5 text-caption text-muted transition-[background-color,color,transform] duration-300 ease-[var(--ease-standard)] outline-none select-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.95] data-[state=checked]:bg-surface-field data-[state=checked]:text-foreground"
    >
      <span
        aria-hidden
        className="h-12 w-full rounded-[var(--radius-sm)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] transition-shadow duration-300 group-data-[state=checked]/tile:shadow-[0_0_0_2px_var(--surface-panel),0_0_0_3.5px_var(--chip-selected-ring)]"
        style={{ background: FINISH_SWATCH[finish] }}
      />
      <span className="w-full truncate text-center">{FINISH_LABEL[finish]}</span>
    </RadioPrimitive.Item>
  );
}

function FinishTool({ compact }: { compact?: boolean }) {
  const { finish, setFinish } = useEditor();
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (compact) ref.current?.querySelector('[data-state="checked"]')?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [finish, compact]);
  if (compact) {
    // Phones: one swipeable row so the sticker stays in view
    return (
      <RadioPrimitive.Root
        ref={ref}
        aria-label="Finish"
        value={finish}
        onValueChange={(v) => setFinish(v as Finish)}
        className="-mx-[var(--window-pad)] flex gap-1.5 overflow-x-auto px-[var(--window-pad)] [scrollbar-width:none] [&>*]:w-[72px] [&>*]:shrink-0 [&_span[aria-hidden]]:h-10"
      >
        {FINISH_GROUPS.map((g, gi) => (
          <React.Fragment key={g.label}>
            {gi > 0 && <span aria-hidden className="!w-px shrink-0 self-stretch bg-[var(--border-hairline)]" />}
            {g.finishes.map((f) => (
              <FinishTile key={f} finish={f} />
            ))}
          </React.Fragment>
        ))}
      </RadioPrimitive.Root>
    );
  }
  return (
    <div className="flex flex-col gap-3">
    <RadioPrimitive.Root aria-label="Finish" value={finish} onValueChange={(v) => setFinish(v as Finish)} className="flex flex-col gap-3">
      {FINISH_GROUPS.map((g) => (
        <div key={g.label} role="group" aria-label={g.label} className="flex flex-col gap-1">
          <span className="px-1.5 text-caption text-subtle">{g.label}</span>
          <div className="grid grid-cols-3 gap-1.5">
            {g.finishes.map((f) => (
              <FinishTile key={f} finish={f} />
            ))}
          </div>
        </div>
      ))}
    </RadioPrimitive.Root>
    </div>
  );
}

const OPTION_ITEM =
  "rounded-[var(--radius-md)] px-2.5 py-1.5 text-left text-footnote text-muted transition-colors outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] data-[state=checked]:bg-surface-field data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]";

/** Glossy only: smooth vinyl or the pebbled plastic looks. */
function GlossyControls() {
  const film = useEditor((s) => s.glossyFilm);
  const setFilm = useEditor((s) => s.setGlossyFilm);
  return (
    <div role="group" aria-label="Glossy surface" className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-3">
      <span className="px-1.5 text-caption text-subtle">Surface</span>
      <RadioPrimitive.Root aria-label="Glossy surface" value={film} onValueChange={(v) => setFilm(v as GlossyFilm)} className="grid grid-cols-2 gap-1.5">
        {GLOSSY_FILMS.map((f) => (
          <RadioPrimitive.Item key={f} value={f} className={OPTION_ITEM}>
            {GLOSSY_FILM_LABEL[f]}
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
    </div>
  );
}

/** Holo only: which holographic film, and where white ink goes under the print. */
function HoloControls() {
  const film = useEditor((s) => s.holoFilm);
  const setFilm = useEditor((s) => s.setHoloFilm);
  const white = useEditor((s) => s.holoWhite);
  const setWhite = useEditor((s) => s.setHoloWhite);
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-3">
      <div role="group" aria-label="Holo film" className="flex flex-col gap-1">
        <span className="px-1.5 text-caption text-subtle">Holo film</span>
        <RadioPrimitive.Root aria-label="Holo film" value={film} onValueChange={(v) => setFilm(v as HoloFilm)} className="grid grid-cols-2 gap-1.5">
          {HOLO_FILMS.map((f) => (
            <RadioPrimitive.Item key={f} value={f} className={OPTION_ITEM}>
              {HOLO_FILM_LABEL[f]}
            </RadioPrimitive.Item>
          ))}
        </RadioPrimitive.Root>
      </div>
      <div role="group" aria-label="Border" className="flex flex-col gap-1">
        <span className="px-1.5 text-caption text-subtle">Border</span>
        <RadioPrimitive.Root aria-label="Border" value={white} onValueChange={(v) => setWhite(v as HoloWhite)} className="grid grid-cols-2 gap-1.5">
          {HOLO_WHITES.map((w) => (
            <RadioPrimitive.Item key={w} value={w} className={OPTION_ITEM}>
              {HOLO_WHITE_LABEL[w]}
            </RadioPrimitive.Item>
          ))}
        </RadioPrimitive.Root>
      </div>
    </div>
  );
}

/**
 * The Adjust window: options for the chosen finish (holo film, stamp print)
 * and Inflate, which works with every finish. Kept out of the Finish window
 * so the picker stays a clean grid.
 */
function AdjustTool() {
  const finish = useEditor((s) => s.finish);
  return (
    <div className="flex flex-col gap-3 [&>*:first-child]:border-t-0 [&>*:first-child]:pt-0">
      {finish === "stamp" && <StampStyleControl />}
      {finish === "glossy" && <GlossyControls />}
      {finish === "holo" && <HoloControls />}
      {finish === "knit" && <KnitControls />}
      <InflateControls />
    </div>
  );
}

/** Knit only: how big the stitches are. */
function KnitControls() {
  const size = useEditor((s) => s.knitSize);
  const setSize = useEditor((s) => s.setKnitSize);
  return (
    <div className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-3">
      <Row label="Stitch size" value={size < 34 ? "Small" : size < 67 ? "Medium" : "Large"}>
        <Slider size="sm" aria-label="Stitch size" min={0} max={100} step={5} value={[size]} onValueChange={([v]) => setSize(v)} />
      </Row>
    </div>
  );
}

/**
 * Inflate, for every finish. Deliberately small: one switch and two plain
 * sliders, instead of pressure, stiffness, seam pull and quilting settings.
 */
function InflateControls() {
  const s = useEditor();
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
      <label className="flex items-center justify-between gap-3 px-1.5">
        <span className="flex flex-col">
          <span className="text-footnote text-foreground">Inflate</span>
          <span className="text-caption text-subtle">Puff it up like a sewn cushion</span>
        </span>
        <SwitchPrimitive.Root
          checked={s.inflate}
          onCheckedChange={s.setInflate}
          aria-label="Inflate"
          className="relative h-5 w-9 shrink-0 cursor-pointer rounded-full bg-surface-field shadow-[inset_0_0_0_1px_var(--border-hairline)] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] data-[state=checked]:bg-[var(--chip-selected-ring)]"
        >
          <SwitchPrimitive.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform duration-200 ease-[var(--ease-standard)] data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-black" />
        </SwitchPrimitive.Root>
      </label>
      {s.inflate && (
        <>
          <Row label="Puffiness" value={`${s.puffiness}%`}>
            <Slider size="sm" aria-label="Puffiness" min={10} max={100} step={5} value={[s.puffiness]} onValueChange={([v]) => s.setPuffiness(v)} />
          </Row>
          <Row label="Seam wrinkles" value={`${s.seamWrinkles}%`}>
            <Slider size="sm" aria-label="Seam wrinkles" min={0} max={100} step={5} value={[s.seamWrinkles]} onValueChange={([v]) => s.setSeamWrinkles(v)} />
          </Row>
        </>
      )}
    </div>
  );
}

/** Stamp only: which print process the stamp is printed with. */
function StampStyleControl() {
  const style = useEditor((s) => s.stampStyle);
  const setStyle = useEditor((s) => s.setStampStyle);
  return (
    <div role="group" aria-label="Stamp print" className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-3">
      <span className="px-1.5 text-caption text-subtle">Stamp print</span>
      <RadioPrimitive.Root aria-label="Stamp print" value={style} onValueChange={(v) => setStyle(v as StampStyle)} className="grid grid-cols-2 gap-1.5">
        {STAMP_STYLES.map((s) => (
          <RadioPrimitive.Item
            key={s}
            value={s}
            className="rounded-[var(--radius-md)] px-2.5 py-1.5 text-left text-footnote text-muted transition-colors outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] data-[state=checked]:bg-surface-field data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]"
          >
            {STAMP_STYLE_LABEL[s]}
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
    </div>
  );
}

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <label className="grid grid-cols-[84px_1fr_56px] items-center gap-2 text-caption text-muted">
      <span>{label}</span>
      {children}
      <span className="rounded-[var(--radius-sm)] bg-surface-field px-1.5 py-1 text-right font-mono text-caption text-foreground tabular-nums shadow-[inset_0_0_0_1px_var(--border-hairline)]">
        {value}
      </span>
    </label>
  );
}

/** Little outline icons for the cut shapes (Phosphor has no die-cut contour). */
const SHAPE_ICON: Record<CutShape, React.ReactNode> = {
  contour: <path d="M6 18c-3-4 0-9 4-9 1-4 7-5 9-1 4 1 5 6 2 9-1 3-5 4-8 3-3 1-6 0-7-2z" />,
  circle: <circle cx="13" cy="13" r="9" />,
  rounded: <rect x="4" y="4" width="18" height="18" rx="5" />,
  rectangle: <rect x="3" y="7" width="20" height="12" rx="1" />,
};

const cm = (mm: number) => `${+(mm / 10).toFixed(1)} cm`;

/**
 * The Cut window: real size, the shape of the cut, the white border and
 * (for contour cuts) how smooth the outline is.
 */
function CutTool() {
  const s = useEditor();
  const stamp = s.finish === "stamp";
  const preset = (SIZE_PRESETS as readonly number[]).includes(s.sizeMm);
  const [custom, setCustom] = React.useState(!preset);
  const [draft, setDraft] = React.useState(String(s.sizeMm / 10));
  const changed =
    s.borderMm !== DEFAULTS.borderMm || s.smoothing !== DEFAULTS.smoothing || s.sizeMm !== DEFAULTS.sizeMm || s.cutShape !== DEFAULTS.cutShape;
  const commit = (text: string) => {
    const v = parseFloat(text.replace(",", "."));
    if (Number.isFinite(v)) s.setSizeMm(v * 10);
    setDraft(String(useEditor.getState().sizeMm / 10));
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Size" className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1.5 text-caption">
          <span className="text-subtle">Size</span>
          <span className="font-mono text-foreground tabular-nums">{cm(s.sizeMm)}</span>
        </div>
        <RadioPrimitive.Root
          aria-label="Sticker size"
          value={custom ? "custom" : String(s.sizeMm)}
          onValueChange={(v) => {
            if (v === "custom") {
              setCustom(true);
              setDraft(String(s.sizeMm / 10));
              return;
            }
            setCustom(false);
            s.setSizeMm(Number(v));
          }}
          className="grid grid-cols-4 gap-1.5"
        >
          {SIZE_PRESETS.map((mm) => (
            <RadioPrimitive.Item key={mm} value={String(mm)} className={cn(OPTION_ITEM, "text-center")}>
              {mm / 10}
            </RadioPrimitive.Item>
          ))}
          <RadioPrimitive.Item value="custom" className={cn(OPTION_ITEM, "text-center")}>
            Custom
          </RadioPrimitive.Item>
        </RadioPrimitive.Root>
        {custom && (
          <label className="flex items-center gap-2 px-1.5 text-caption text-muted">
            <span>Longest side</span>
            <input
              type="number"
              inputMode="decimal"
              min={SIZE_RANGE.min / 10}
              max={SIZE_RANGE.max / 10}
              step={0.5}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={(e) => commit(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
              className="h-7 w-20 rounded-[var(--radius-sm)] bg-surface-field px-2 text-right font-mono text-foreground tabular-nums shadow-[inset_0_0_0_1px_var(--border-hairline)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
            <span>cm</span>
            <span className="ml-auto text-subtle">
              {SIZE_RANGE.min / 10} to {SIZE_RANGE.max / 10}
            </span>
          </label>
        )}
      </div>

      <div role="group" aria-label="Shape" className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3">
        <div className="flex items-center justify-between px-1.5 text-caption">
          <span className="text-subtle">Shape</span>
          <span className="text-foreground">{stamp ? "Perforated" : CUT_SHAPE_LABEL[s.cutShape]}</span>
        </div>
        <RadioPrimitive.Root
          aria-label="Cut shape"
          value={s.cutShape}
          onValueChange={(v) => s.setCutShape(v as CutShape)}
          disabled={stamp}
          className="grid grid-cols-4 gap-1.5 data-[disabled]:opacity-40"
        >
          {CUT_SHAPES.map((sh) => (
            <RadioPrimitive.Item key={sh} value={sh} className={cn(OPTION_ITEM, "flex flex-col items-center gap-1 px-1 py-2 text-center text-caption")}>
              <svg aria-hidden viewBox="0 0 26 26" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.6}>
                {SHAPE_ICON[sh]}
              </svg>
              {CUT_SHAPE_LABEL[sh]}
            </RadioPrimitive.Item>
          ))}
        </RadioPrimitive.Root>
        {stamp && <p className="px-1.5 text-caption text-subtle">Stamps keep their perforated edge.</p>}
      </div>

      <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
        <Row label="White border" value={`${s.borderMm}mm`}>
          <Slider size="sm" aria-label="White border" min={1} max={8} step={0.5} value={[s.borderMm]} onValueChange={([v]) => s.setBorderMm(v)} />
        </Row>
        {s.cutShape === "contour" && (
          <Row label="Smoothing" value={`${s.smoothing}%`}>
            <Slider size="sm" aria-label="Outline smoothing" min={0} max={100} step={5} value={[s.smoothing]} onValueChange={([v]) => s.setSmoothing(v)} />
          </Row>
        )}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-caption text-subtle">The cut is made automatically.</p>
        <Button
          variant="ghost"
          size="xs"
          disabled={!changed}
          onClick={() => {
            s.resetCut();
            setCustom(false);
          }}
        >
          <ArrowCounterClockwiseIcon /> Reset
        </Button>
      </div>
    </div>
  );
}

function ObjectTool() {
  const { view, setView, object, setObject, stickerCount, setStickerCount, stickerSizeMix, setStickerSizeMix, addBombSticker, shuffleBomb } = useEditor();
  return (
    <div className="flex flex-col gap-3">
    <RadioPrimitive.Root
      aria-label="Stick it on"
      value={view === "object" ? object : ""}
      onValueChange={(v) => {
        setObject(v as BombObject);
        setView("object");
      }}
      className="grid grid-cols-2 gap-1.5"
    >
      {OBJECTS.map((o) => (
        <RadioPrimitive.Item
          key={o}
          value={o}
          className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-surface-field text-caption text-muted shadow-[inset_0_0_0_1px_var(--border-hairline)] transition-[background-color,color,box-shadow,transform] duration-300 outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.96] data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]"
        >
          <span aria-hidden className="text-2xl">{OBJECT_META[o].emoji}</span>
          {OBJECT_META[o].label}
        </RadioPrimitive.Item>
      ))}
    </RadioPrimitive.Root>
      <Row label="Stickers" value={`${stickerCount}`}>
        <Slider size="sm" aria-label="Number of stickers" min={4} max={12} step={1} value={[stickerCount]} onValueChange={([v]) => setStickerCount(v)} />
      </Row>
      <Row label="Size mix" value={`${stickerSizeMix}%`}>
        <Slider size="sm" aria-label="Sticker size mix" min={0} max={100} step={5} value={[stickerSizeMix]} onValueChange={([v]) => setStickerSizeMix(v)} />
      </Row>
      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" disabled={view !== "object"} onClick={addBombSticker}>
          <PlusIcon /> Add sticker
        </Button>
        <Button variant="secondary" size="sm" disabled={view !== "object"} onClick={shuffleBomb}>
          <ShuffleIcon /> Shuffle
        </Button>
      </div>
      <p className="text-caption text-subtle">Tap a sticker on the object to move, size, rotate or delete it.</p>
    </div>
  );
}

const FORMATS = [
  ["png", "PNG to print", "300 DPI, transparent"],
  ["pdf", "PDF with cut line", "Print shops, cutters"],
  ["svg", "Cut line SVG", "Cricut, Silhouette"],
  ["glb", "3D model", "GLB for Blender or AR"],
  ["video", "Video", "MP4 loop, for Instagram"],
] as const;

/** Cut line SVG: the same smooth outline the white border uses, in mm. */
function CutSvgExport() {
  const { artSrc, finish } = useEditor();
  const cut = useCut();
  const [busy, setBusy] = React.useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const art = await loadImage(artSrc);
      if (!art) return;
      const layout = drawSticker(document.createElement("canvas"), { ...cut, scale: 1, art });
      if (!layout.cut?.length || !layout.unitsPerMm) return;
      const svg = cutLineSvg(layout.cut, layout.unitsPerMm);
      downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "stickaah-cut-line.svg");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" disabled={busy || finish === "stamp"} onClick={run} title={finish === "stamp" ? "Stamps use their perforated edge" : undefined}>
      <DownloadSimpleIcon /> {busy ? "Tracing…" : "Download cut line SVG"}
    </Button>
  );
}

function ExportTool() {
  const [format, setFormat] = React.useState("png");
  return (
    <div className="flex flex-col gap-3">
      <RadioPrimitive.Root aria-label="Format" value={format} onValueChange={setFormat} className="flex flex-col gap-1">
        {FORMATS.map(([v, t, sub]) => (
          <RadioPrimitive.Item
            key={v}
            value={v}
            className="flex cursor-pointer items-center justify-between rounded-[var(--radius-md)] px-2.5 py-2 text-left text-caption text-muted transition-colors outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] data-[state=checked]:bg-surface-field data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]"
          >
            <span className="text-footnote">{t}</span>
            <span className="text-subtle">{sub}</span>
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
      {format === "svg" ? (
        <CutSvgExport />
      ) : format === "video" ? (
        <VideoExport />
      ) : (
        <Button variant="secondary" size="sm" disabled title="Downloads arrive in a later round">
          <DownloadSimpleIcon /> Download (coming soon)
        </Button>
      )}
      <HoloPrintExport />
      <HqExport />
    </div>
  );
}

/**
 * Video: a looping MP4 of the live view. A tilt loop for the single
 * sticker, two eased turns for the sticker bomb.
 */
function VideoExport() {
  const record = useVideo((s) => s.record);
  const progress = useVideo((s) => s.progress);
  const setProgress = useVideo((s) => s.setProgress);
  const view = useEditor((s) => s.view);
  const finish = useEditor((s) => s.finish);
  const [size, setSize] = React.useState<VideoSize>("square");
  const [error, setError] = React.useState<string | null>(null);
  const busy = progress !== null;
  const run = async () => {
    if (!record) return;
    setError(null);
    setProgress(0);
    try {
      const blob = await record(size, setProgress);
      downloadBlob(blob, `stickaah-${view === "object" ? "spin" : finish}-${size}.mp4`);
    } catch (e) {
      console.error("Video export failed", e);
      setError(
        e instanceof Error && e.message === "no-mp4"
          ? "This browser can't make MP4 files. Try Chrome, Edge or Safari."
          : "That video failed. Try again, or try a smaller size.",
      );
    } finally {
      setProgress(null);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <RadioPrimitive.Root aria-label="Video size" value={size} onValueChange={(v) => setSize(v as VideoSize)} className="grid grid-cols-3 gap-1.5">
        {(Object.keys(VIDEO_SIZES) as VideoSize[]).map((k) => (
          <RadioPrimitive.Item key={k} value={k} disabled={busy} className={cn(OPTION_ITEM, "flex flex-col items-center gap-1 px-1 py-2 text-center")}>
            <span aria-hidden className="grid size-5 place-items-center">
              <span
                className="rounded-[3px] border-[1.5px] border-current"
                style={{ width: Math.round((18 * VIDEO_SIZES[k].w) / Math.max(VIDEO_SIZES[k].w, VIDEO_SIZES[k].h)), height: Math.round((18 * VIDEO_SIZES[k].h) / Math.max(VIDEO_SIZES[k].w, VIDEO_SIZES[k].h)) }}
              />
            </span>
            {VIDEO_SIZES[k].label}
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
      <Button variant="secondary" size="sm" disabled={!record || busy} onClick={run}>
        <DownloadSimpleIcon /> {busy ? `Recording ${Math.round((progress ?? 0) * 100)}%` : "Download video"}
      </Button>
      <p className="text-caption text-subtle">
        {error ??
          `${VIDEO_SIZES[size].sub}. ${view === "object" ? `Two smooth turns, about ${Math.round(SPIN_SECONDS * SPIN_TURNS)} s` : `A gentle tilt, ${TILT_LOOP_SECONDS} s`}, loops cleanly.`}
      </p>
    </div>
  );
}

/** Holo finish only: the two files a print shop needs for holographic vinyl. */
function HoloPrintExport() {
  const finish = useEditor((s) => s.finish);
  const artSrc = useEditor((s) => s.artSrc);
  const holoWhite = useEditor((s) => s.holoWhite);
  const cut = useCut();
  const [busy, setBusy] = React.useState(false);
  if (finish !== "holo") return null;
  const run = async () => {
    setBusy(true);
    try {
      const { colour, whiteInk } = await holoPrintFiles(artSrc, { mode: holoWhite, ...cut });
      downloadBlob(colour, "stickaah-holo-colour.png");
      setTimeout(() => downloadBlob(whiteInk, "stickaah-holo-white-ink.png"), 400);
    } catch (e) {
      console.error("Holo print files failed", e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3">
      <Button variant="secondary" size="sm" disabled={busy} onClick={run}>
        <DownloadSimpleIcon /> Holo vinyl print files
      </Button>
      <p className="text-caption text-subtle">
        Colour artwork plus a white-ink mask (black = white ink), both sticker size so they line up with the cut line SVG.
      </p>
    </div>
  );
}

/**
 * High quality image: the current view, path traced in the browser like a
 * Blender (Cycles) render. Takes up to a minute or so; the live view pauses meanwhile.
 */
function HqExport() {
  const render = useHq((s) => s.render);
  const finish = useEditor((s) => s.finish);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [error, setError] = React.useState(false);
  const run = async () => {
    if (!render) return;
    setError(false);
    setProgress(0);
    try {
      const blob = await render(240, setProgress);
      if (blob) downloadBlob(blob, `stickaah-${finish}-hq.png`);
      else setError(true);
    } catch (e) {
      console.error("High quality render failed", e);
      setError(true);
    } finally {
      setProgress(null);
    }
  };
  const busy = progress !== null;
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3">
      <Button variant="primary" size="sm" disabled={!render || busy} onClick={run}>
        <DownloadSimpleIcon /> {busy ? (progress ? `Rendering ${Math.round(progress * 100)}%` : "Preparing…") : "High quality image"}
      </Button>
      {busy && (
        <div className="h-1 overflow-hidden rounded-full bg-surface-field" aria-hidden>
          <div className="h-full bg-[var(--chip-selected-ring)] transition-[width]" style={{ width: `${(progress ?? 0) * 100}%` }} />
        </div>
      )}
      <p className="text-caption text-subtle">
        {error ? "That render failed. Try again, or try another finish." : "Renders this view with real light bounces, like Blender. The first one can take up to a minute."}
      </p>
    </div>
  );
}

/* ---------- Windows ---------- */

const TITLES: Record<ToolId, string> = {
  art: "Art",
  finish: "Finish",
  adjust: "Adjust",
  cut: "Cut",
  object: "Stick it on",
  export: "Export",
};

function ToolWindow({ id, onClose, onAddArt, className, phone }: { id: ToolId; onClose: () => void; onAddArt: () => void; className?: string; phone?: boolean }) {
  return (
    <FloatingWindow
      title={TITLES[id]}
      className={cn("w-full", className)}
      bodyClassName="px-[var(--window-pad)] pb-[var(--window-pad)]"
      actions={
        <button
          type="button"
          aria-label={`Close ${TITLES[id]}`}
          onClick={onClose}
          className="grid size-7 cursor-pointer place-items-center rounded-[var(--radius-sm)] text-subtle transition-colors outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&_svg]:size-3.5"
        >
          <XIcon />
        </button>
      }
    >
      {id === "art" && <ArtTool onAddArt={onAddArt} />}
      {id === "finish" && <FinishTool compact={phone} />}
      {id === "adjust" && <AdjustTool />}
      {id === "cut" && <CutTool />}
      {id === "object" && <ObjectTool />}
      {id === "export" && <ExportTool />}
    </FloatingWindow>
  );
}

/** Where each window docks by default on desktop: left column, right column, or centre. */
const COLUMN: Record<ToolId, "left" | "right" | "center"> = {
  art: "left",
  cut: "left",
  finish: "right",
  adjust: "left",
  object: "right",
  export: "center",
};

export function ToolWindows({
  open,
  onClose,
  onAddArt,
  phone,
}: {
  open: Set<ToolId>;
  onClose: (id: ToolId) => void;
  onAddArt: () => void;
  phone: boolean;
}) {
  const smooth = useSpring("smooth");
  const list = TOOLS.map((t) => t.id).filter((id) => open.has(id));
  const win = (id: ToolId) => (
    <motion.div
      key={id}
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.15 } }}
      transition={smooth}
      className="pointer-events-auto"
    >
      <ToolWindow id={id} onClose={() => onClose(id)} onAddArt={onAddArt} phone={phone} className={phone ? "max-h-[46dvh] overflow-y-auto" : undefined} />
    </motion.div>
  );

  if (phone) {
    return (
      <div className="pointer-events-none absolute inset-x-[var(--edge)] bottom-[calc(var(--edge)+var(--dock-h)+var(--gap))] z-30 mx-auto md:max-w-[440px]">
        <AnimatePresence mode="popLayout">{list.slice(-1).map(win)}</AnimatePresence>
      </div>
    );
  }
  const col = (c: "left" | "right" | "center") => list.filter((id) => COLUMN[id] === c);
  return (
    <>
      <div className="pointer-events-none absolute top-[calc(var(--edge)+var(--bar-h)+var(--gap))] bottom-[calc(var(--edge)+var(--dock-h)+var(--gap))] left-[var(--edge)] z-20 flex w-[288px] flex-col justify-end gap-[var(--gap)]">
        <AnimatePresence mode="popLayout">{col("left").map(win)}</AnimatePresence>
      </div>
      <div className="pointer-events-none absolute top-[calc(var(--edge)+var(--bar-h)+var(--gap))] right-[var(--edge)] bottom-[calc(var(--edge)+var(--dock-h)+var(--gap))] z-20 flex w-[300px] flex-col justify-end gap-[var(--gap)]">
        <AnimatePresence mode="popLayout">{col("right").map(win)}</AnimatePresence>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--edge)+var(--dock-h)+var(--gap))] z-30 flex justify-center">
        <div className="w-[340px]">
          <AnimatePresence mode="popLayout">{col("center").map(win)}</AnimatePresence>
        </div>
      </div>
    </>
  );
}
