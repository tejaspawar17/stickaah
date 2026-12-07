"use client";

import Link from "next/link";
import { Code } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { STEPS, useEditor } from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import { SampleSticker, stickerMask } from "./sample-sticker";
import { FINISH_LABEL, STEP_META, StepPanel } from "./step-panels";
import { TiltSticker } from "./tilt-sticker";

export function EditorShell() {
  const { step, setStep, finish, borderMm } = useEditor();
  const borderPx = borderMm * 2.4;

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <Link href="/" className="flex items-center gap-2" aria-label="Stickaah home">
            <span
              aria-hidden
              className="grid size-7 -rotate-6 place-items-center rounded-[10px] bg-accent font-[family-name:var(--font-display)] text-sm font-extrabold text-accent-foreground shadow-[0_0_0_2px_var(--sticker-paper)]"
            >
              S
            </span>
            <span className="font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight">
              Stickaah
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/style-guide">Style guide</Link>
            </Button>
            <Button asChild variant="ghost" size="icon" aria-label="Source code on GitHub">
              <a href="https://github.com/tejaspawar17/stickaah" target="_blank" rel="noreferrer">
                <Code />
              </a>
            </Button>
            <Button variant="primary" size="sm" onClick={() => setStep("export")}>
              Export
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Desktop step rail */}
          <nav
            aria-label="Steps"
            className="hidden w-20 shrink-0 flex-col items-center gap-1 border-r border-border py-4 lg:flex"
          >
            {STEPS.map((s, i) => {
              const { label, icon: Icon } = STEP_META[s];
              return (
                <Tooltip key={s} label={`${i + 1}. ${label}`}>
                  <button
                    type="button"
                    aria-current={step === s ? "step" : undefined}
                    onClick={() => setStep(s)}
                    className={cn(
                      "flex w-16 flex-col items-center gap-1 rounded-[var(--radius-md)] py-2.5 text-[11px] font-medium text-muted transition-colors duration-[var(--duration-fast)] outline-none hover:bg-surface-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent",
                      step === s && "bg-surface-raised text-foreground",
                    )}
                  >
                    <Icon className={cn("size-5", step === s && "text-accent")} aria-hidden />
                    {label}
                  </button>
                </Tooltip>
              );
            })}
          </nav>

          {/* Canvas */}
          <main className="canvas-grid relative flex min-h-0 flex-1 items-center justify-center p-6">
            <TiltSticker finish={finish} mask={stickerMask(borderPx)} className="h-full w-full">
              <SampleSticker borderPx={borderPx} />
            </TiltSticker>
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs text-muted backdrop-blur">
              {FINISH_LABEL[finish]} · {borderMm} mm border
            </div>
          </main>

          {/* Controls: right panel on desktop, bottom sheet on mobile */}
          <aside className="flex max-h-[46dvh] shrink-0 flex-col border-t border-border bg-background lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l lg:p-3">
            <Panel className="min-h-0 flex-1 overflow-y-auto rounded-none border-0 lg:rounded-[var(--radius-lg)] lg:border">
              <div className="px-4 pt-4">
                <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">
                  {STEP_META[step].label}
                </h2>
              </div>
              <StepPanel step={step} />
            </Panel>

            {/* Mobile step bar */}
            <nav
              aria-label="Steps"
              className="grid grid-cols-5 border-t border-border pb-[env(safe-area-inset-bottom)] lg:hidden"
            >
              {STEPS.map((s) => {
                const { label, icon: Icon } = STEP_META[s];
                return (
                  <button
                    key={s}
                    type="button"
                    aria-current={step === s ? "step" : undefined}
                    onClick={() => setStep(s)}
                    className={cn(
                      "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted outline-none focus-visible:bg-surface-raised",
                      step === s && "text-foreground",
                    )}
                  >
                    <Icon className={cn("size-5", step === s && "text-accent")} aria-hidden />
                    {label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      </div>
    </TooltipProvider>
  );
}
