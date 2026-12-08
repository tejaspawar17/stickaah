"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, ImagePlus } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import {
  FINISHES,
  OBJECTS,
  STEPS,
  useEditor,
  type Step,
} from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import {
  FINISH_LABEL,
  FINISH_SWATCH,
  OBJECT_META,
  STEP_META,
} from "@/components/editor/step-panels";

function Pill({
  active,
  children,
  className,
  ...props
}: React.ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "flex h-10 shrink-0 items-center gap-2 rounded-[14px] px-3.5 text-[13px] font-medium whitespace-nowrap text-white/55 transition-[background-color,color,transform] duration-[var(--duration-fast)] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4",
        active && "bg-white/[0.1] text-white",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function Controls({ step }: { step: Step }) {
  const s = useEditor();
  switch (step) {
    case "upload":
      return (
        <>
          <Pill disabled title="Arrives in step 2">
            <ImagePlus aria-hidden /> Upload image
          </Pill>
          <Pill active>Sample sticker</Pill>
        </>
      );
    case "cut":
      return (
        <div className="flex w-full flex-col gap-3 px-2 py-1 sm:w-auto sm:flex-row sm:gap-6">
          <label className="flex items-center gap-3 text-[13px] text-white/60">
            <span className="w-14 shrink-0">Border</span>
            <Slider className="w-full sm:w-40" aria-label="Border width" min={2} max={12} step={1} value={[s.borderMm]} onValueChange={([v]) => s.setBorderMm(v)} formatValue={(v) => `${v} mm`} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-white">{s.borderMm} mm</span>
          </label>
          <label className="flex items-center gap-3 text-[13px] text-white/60">
            <span className="w-14 shrink-0">Smooth</span>
            <Slider className="w-full sm:w-40" aria-label="Outline smoothing" min={0} max={100} step={5} value={[s.smoothing]} onValueChange={([v]) => s.setSmoothing(v)} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-white">{s.smoothing}%</span>
          </label>
        </div>
      );
    case "finish":
      return (
        <>
          {FINISHES.map((f) => (
            <Pill key={f} active={s.finish === f} onClick={() => s.setFinish(f)} className="pl-1.5">
              <span aria-hidden className="size-7 rounded-[9px] ring-1 ring-white/10" style={{ background: FINISH_SWATCH[f] }} />
              {FINISH_LABEL[f]}
            </Pill>
          ))}
        </>
      );
    case "bomb":
      return (
        <>
          {OBJECTS.map((o) => (
            <Pill key={o} active={s.object === o} onClick={() => s.setObject(o)}>
              <span aria-hidden className="text-lg leading-none">{OBJECT_META[o].emoji}</span>
              {OBJECT_META[o].label}
            </Pill>
          ))}
        </>
      );
    case "export":
      return (
        <>
          {["Print PNG", "PDF + cut line", "Cut line SVG", "3D model (GLB)", "Instagram story"].map((t) => (
            <Pill key={t} disabled title="Arrives in step 3">
              <Download aria-hidden /> {t}
            </Pill>
          ))}
        </>
      );
  }
}

/** Bottom dock: contextual controls above, step tabs below. */
export function Dock() {
  const { step, setStep } = useEditor();
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:p-5">
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-auto flex max-w-full gap-1 overflow-x-auto rounded-[18px] border border-white/[0.06] bg-[#1b1b1d]/90 p-1 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl [scrollbar-width:none]"
        >
          <Controls step={step} />
        </motion.div>
      </AnimatePresence>
      <nav aria-label="Steps" className="pointer-events-auto flex max-w-full gap-1 overflow-x-auto rounded-[18px] border border-white/[0.06] bg-[#1b1b1d]/90 p-1 backdrop-blur-xl [scrollbar-width:none]">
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
                "flex h-10 items-center gap-2 rounded-[14px] px-3 text-[13px] font-medium text-white/55 transition-colors duration-[var(--duration-fast)] outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-accent sm:px-4 [&_svg]:size-4",
                active && "bg-accent text-accent-foreground hover:text-accent-foreground",
              )}
            >
              <Icon aria-hidden />
              <span className={cn(!active && "hidden sm:inline")}>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
