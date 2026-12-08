"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { DownloadSimpleIcon, ImageSquareIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Chip, Swatch } from "@/components/ui/panel";
import { RadioCard, RadioCards } from "@/components/ui/radio-cards";
import { Slider } from "@/components/ui/slider";
import { useSpring } from "@/lib/design-tokens";
import {
  FINISHES,
  OBJECTS,
  STEPS,
  useEditor,
  type BombObject,
  type Finish,
  type Step,
} from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import {
  FINISH_LABEL,
  FINISH_SWATCH,
  OBJECT_META,
  STEP_META,
} from "@/components/editor/editor-meta";

function Controls({ step }: { step: Step }) {
  const s = useEditor();
  switch (step) {
    case "upload":
      return (
        <>
          <Button variant="ghost" disabled title="Coming soon">
            <ImageSquareIcon aria-hidden /> Upload image
          </Button>
          <Chip active className="pl-3">Sample: duck</Chip>
        </>
      );
    case "cut":
      return (
        <div className="flex w-full flex-col gap-3 px-2 py-1 sm:w-auto sm:flex-row sm:gap-6">
          <label className="flex items-center gap-3 text-footnote text-muted">
            <span className="w-14 shrink-0">Border</span>
            <Slider className="w-full sm:w-40" aria-label="Border width" min={2} max={12} step={1} value={[s.borderMm]} onValueChange={([v]) => s.setBorderMm(v)} formatValue={(v) => `${v} mm`} />
            <span className="w-12 shrink-0 text-right font-mono text-caption text-foreground">{s.borderMm} mm</span>
          </label>
          <label className="flex items-center gap-3 text-footnote text-muted">
            <span className="w-14 shrink-0">Smooth</span>
            <Slider className="w-full sm:w-40" aria-label="Outline smoothing" min={0} max={100} step={5} value={[s.smoothing]} onValueChange={([v]) => s.setSmoothing(v)} formatValue={(v) => `${v}%`} />
            <span className="w-12 shrink-0 text-right font-mono text-caption text-foreground">{s.smoothing}%</span>
          </label>
        </div>
      );
    case "finish":
      return (
        <RadioCards aria-label="Finish" value={s.finish} onValueChange={(v) => s.setFinish(v as Finish)}>
          {FINISHES.map((f) => (
            <RadioCard key={f} value={f}>
              <Swatch background={FINISH_SWATCH[f]} />
              {FINISH_LABEL[f]}
            </RadioCard>
          ))}
        </RadioCards>
      );
    case "bomb":
      return (
        <RadioCards aria-label="Object" value={s.object} onValueChange={(v) => s.setObject(v as BombObject)}>
          {OBJECTS.map((o) => (
            <RadioCard key={o} value={o} className="pl-2.5">
              <span aria-hidden className="text-lg leading-none">{OBJECT_META[o].emoji}</span>
              {OBJECT_META[o].label}
            </RadioCard>
          ))}
        </RadioCards>
      );
    case "export":
      return (
        <>
          {["Print PNG", "PDF + cut line", "Cut line SVG", "3D model (GLB)", "Instagram story"].map((t) => (
            <Button key={t} variant="ghost" disabled title="Coming soon">
              <DownloadSimpleIcon aria-hidden /> {t}
            </Button>
          ))}
        </>
      );
  }
}

/** Bottom dock: contextual controls above, step tabs below. */
export function Dock() {
  const { step, setStep } = useEditor();
  const snappy = useSpring("snappy");
  const smooth = useSpring("smooth");
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:p-5">
      {/* The bar morphs its size between steps while the contents cross-fade */}
      <motion.div
        layout
        transition={smooth}
        style={{ borderRadius: 20 }}
        className="glass-thick pointer-events-auto max-w-full overflow-hidden"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={step}
            layout="position"
            initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
            transition={smooth}
            className="flex max-w-full items-center gap-1 overflow-x-auto p-1.5 [scrollbar-width:none]"
          >
            <Controls step={step} />
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <nav aria-label="Steps" className="glass-thick pointer-events-auto flex max-w-full gap-0.5 overflow-x-auto rounded-[var(--radius-lg)] p-1 [scrollbar-width:none]">
        {STEPS.map((s) => {
          const { label, icon: Icon } = STEP_META[s];
          const active = step === s;
          return (
            <button
              key={s}
              type="button"
              aria-current={active ? "step" : undefined}
              onClick={() => setStep(s)}
              className={cn(
                "relative flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] px-3 text-footnote font-medium text-muted transition-[color,transform] duration-200 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.96] sm:px-4 [&_svg]:size-4",
                active && "text-accent-foreground hover:text-accent-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId="dock-step-pill"
                  transition={snappy}
                  className="absolute inset-0 rounded-[inherit] bg-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
                />
              )}
              <Icon aria-hidden className="relative" />
              <span className={cn("relative", !active && "hidden sm:inline")}>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
