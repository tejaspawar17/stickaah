"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  ImageSquareIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { RadioGroup as RadioPrimitive } from "radix-ui";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useSpring } from "@/lib/design-tokens";
import { FINISHES, OBJECTS, useEditor, type BombObject, type Finish, type View } from "@/lib/editor-store";
import { FINISH_FAMILIES, FINISH_LABEL, FINISH_SWATCH, OBJECT_META } from "@/components/editor/editor-meta";
import { cn } from "@/lib/utils";

/*
 * The inspector: every control that changes the sticker lives here, in the
 * order you use them (art, finish, cut, preview, export). Desktop shows it as
 * a docked panel on the right, like Figma's design panel. Phones show the
 * same sections as tabs in a bottom sheet.
 */

function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2.5 border-b border-border-subtle px-3 py-3 last:border-b-0", className)}>
      <div className="flex h-6 items-center justify-between">
        <h2 className="text-caption font-semibold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-[4px] bg-surface-field px-1.5 py-0.5 font-sans text-caption text-subtle shadow-[inset_0_-1px_0_var(--border-subtle)]">{children}</kbd>;
}

function ArtSection({ onAddArt }: { onAddArt: () => void }) {
  const { artSrc, artName, resetArt, showArtwork, toggleArtwork } = useEditor();
  const custom = artSrc.startsWith("blob:");
  return (
    <div className="flex items-center gap-2.5">
      <div className="canvas-grid relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-sm)] bg-surface-field shadow-[inset_0_0_0_1px_var(--border-hairline)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URLs and a small local sample */}
        <img src={artSrc} alt="" className="relative max-h-9 max-w-9 object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-footnote text-foreground">{artName}</div>
        <div className="truncate text-caption text-subtle">{custom ? "Your art" : "Drop art to replace"}</div>
      </div>
      {custom && (
        <IconButton label="Back to the sample" className="size-7 [&_svg]:size-3.5" onClick={resetArt}>
          <ArrowCounterClockwiseIcon />
        </IconButton>
      )}
      <IconButton
        label={showArtwork ? "Hide flat artwork" : "Show flat artwork"}
        shortcut={["A"]}
        active={showArtwork}
        className="hidden size-7 lg:grid [&_svg]:size-3.5"
        onClick={toggleArtwork}
      >
        <SidebarSimpleIcon />
      </IconButton>
      <IconButton label="Replace art" shortcut={["U"]} className="size-7 [&_svg]:size-3.5" onClick={onAddArt}>
        <ImageSquareIcon />
      </IconButton>
    </div>
  );
}

function FinishTile({ finish, index }: { finish: Finish; index: number }) {
  return (
    <RadioPrimitive.Item
      value={finish}
      title={`${FINISH_LABEL[finish]} (${index + 1})`}
      className="group/tile flex shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-[var(--radius-md)] p-1.5 text-caption text-muted transition-[background-color,color,transform] duration-300 ease-[var(--ease-standard)] outline-none select-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.95] data-[state=checked]:bg-surface-field data-[state=checked]:text-foreground"
    >
      <span
        aria-hidden
        className="h-11 w-full rounded-[var(--radius-sm)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] transition-shadow duration-300 group-data-[state=checked]/tile:shadow-[0_0_0_2px_var(--gray-100),0_0_0_3.5px_var(--chip-selected-ring)]"
        style={{ background: FINISH_SWATCH[finish] }}
      />
      <span className="w-full truncate text-center">{FINISH_LABEL[finish]}</span>
    </RadioPrimitive.Item>
  );
}

/** Finishes grouped into families; each family has its own accent dot. */
function FinishPicker({ layout }: { layout: "grid" | "row" }) {
  const { finish, setFinish } = useEditor();
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (layout !== "row") return;
    ref.current?.querySelector('[data-state="checked"]')?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [finish, layout]);
  return (
    <RadioPrimitive.Root
      ref={ref}
      aria-label="Finish"
      value={finish}
      onValueChange={(v) => setFinish(v as Finish)}
      className={cn(layout === "grid" ? "flex flex-col gap-2" : "-mx-3 flex gap-3 overflow-x-auto px-3 [scrollbar-width:none]")}
    >
      {FINISH_FAMILIES.map((fam) => (
        <div key={fam.label} className={cn("flex flex-col gap-1", layout === "row" && "shrink-0")}>
          <div className="flex items-center gap-1.5 px-1 text-caption text-subtle">
            <span className="size-1.5 rounded-full" style={{ background: `var(${fam.accent})` }} />
            {fam.label}
          </div>
          <div className={cn(layout === "grid" ? "grid grid-cols-3 gap-1" : "flex gap-1 [&>*]:w-[72px] [&_span[aria-hidden]]:h-14")}>
            {fam.finishes.map((f) => (
              <FinishTile key={f} finish={f} index={FINISHES.indexOf(f)} />
            ))}
          </div>
        </div>
      ))}
    </RadioPrimitive.Root>
  );
}

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <label className="grid grid-cols-[76px_1fr_44px] items-center gap-2 text-caption text-muted">
      <span>{label}</span>
      {children}
      <span className="rounded-[var(--radius-sm)] bg-surface-field px-1.5 py-1 text-right font-mono text-caption text-foreground tabular-nums">
        {value}
      </span>
    </label>
  );
}

function CutControls() {
  const s = useEditor();
  return (
    <div className="flex flex-col gap-2.5">
      <Row label="White border" value={`${s.borderMm}mm`}>
        <Slider size="sm" aria-label="White border" min={2} max={12} step={1} value={[s.borderMm]} onValueChange={([v]) => s.setBorderMm(v)} />
      </Row>
      <Row label="Smoothing" value={`${s.smoothing}%`}>
        <Slider size="sm" aria-label="Outline smoothing" min={0} max={100} step={5} value={[s.smoothing]} onValueChange={([v]) => s.setSmoothing(v)} />
      </Row>
    </div>
  );
}

function PreviewControls() {
  const { view, setView, object, setObject } = useEditor();
  const smooth = useSpring("smooth");
  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as View)} aria-label="Preview" className="w-full">
        <ToggleGroupItem value="sticker" className="h-7 text-caption">Sticker</ToggleGroupItem>
        <ToggleGroupItem value="object" className="h-7 text-caption">On an object</ToggleGroupItem>
      </ToggleGroup>
      {view === "object" && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={smooth}>
          <RadioPrimitive.Root
            aria-label="Object"
            value={object}
            onValueChange={(v) => setObject(v as BombObject)}
            className="grid grid-cols-2 gap-1"
          >
            {OBJECTS.map((o) => (
              <RadioPrimitive.Item
                key={o}
                value={o}
                className="flex h-8 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-surface-field px-2 text-caption text-muted transition-[background-color,color,box-shadow] duration-300 outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]"
              >
                <span aria-hidden>{OBJECT_META[o].emoji}</span>
                {OBJECT_META[o].label}
              </RadioPrimitive.Item>
            ))}
          </RadioPrimitive.Root>
        </motion.div>
      )}
    </div>
  );
}

function ExportButton({ onSave, className }: { onSave: () => void; className?: string }) {
  return (
    <Button variant="primary" size="sm" className={cn("w-full", className)} onClick={onSave}>
      <DownloadSimpleIcon /> Export sticker
    </Button>
  );
}

/** Desktop: a docked panel holding every sticker control. */
export function InspectorPanel({ onAddArt, onSave }: { onAddArt: () => void; onSave: () => void }) {
  const { resetCut, borderMm, smoothing } = useEditor();
  const cutChanged = borderMm !== 6 || smoothing !== 60;
  return (
    <aside
      aria-label="Sticker settings"
      className="glass flex h-full w-[264px] flex-col overflow-hidden rounded-[var(--window-radius)]"
    >
      <div className="flex h-10 shrink-0 items-center border-b border-border-subtle px-3 text-footnote font-medium">Sticker</div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        <Section title="Art">
          <ArtSection onAddArt={onAddArt} />
        </Section>
        <Section title="Finish" action={<Kbd>1–9</Kbd>}>
          <FinishPicker layout="grid" />
        </Section>
        <Section
          title="Cut"
          action={
            cutChanged ? (
              <IconButton label="Reset cut" className="size-6 [&_svg]:size-3.5" onClick={resetCut}>
                <ArrowCounterClockwiseIcon />
              </IconButton>
            ) : null
          }
        >
          <CutControls />
        </Section>
        <Section title="Preview" action={<Kbd>O</Kbd>}>
          <PreviewControls />
        </Section>
      </div>
      <div className="shrink-0 border-t border-border-subtle p-3">
        <ExportButton onSave={onSave} />
      </div>
    </aside>
  );
}

const TABS = ["Finish", "Cut", "Preview", "Art"] as const;
type Tab = (typeof TABS)[number];

/** Phones and tablets: the same sections as tabs in a bottom sheet. */
export function InspectorSheet({ onAddArt }: { onAddArt: () => void }) {
  const [tab, setTab] = React.useState<Tab>("Finish");
  return (
    <div className="glass-thick flex flex-col rounded-[var(--window-radius)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center gap-1 border-b border-border-subtle px-2 pt-2">
        <ToggleGroup type="single" value={tab} onValueChange={(v) => v && setTab(v as Tab)} aria-label="Settings" className="w-full bg-transparent shadow-none">
          {TABS.map((t) => (
            <ToggleGroupItem key={t} value={t} className="h-8 text-caption">
              {t}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="px-3 py-3">
        {tab === "Finish" && <FinishPicker layout="row" />}
        {tab === "Cut" && <CutControls />}
        {tab === "Preview" && <PreviewControls />}
        {tab === "Art" && <ArtSection onAddArt={onAddArt} />}
      </div>
    </div>
  );
}
