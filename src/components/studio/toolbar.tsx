"use client";

import Link from "next/link";
import { Code, Palette } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { STEPS, useEditor } from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import { STEP_META } from "@/components/editor/step-panels";

function Group({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-0.5 rounded-[16px] bg-[#1b1b1d]/90 p-1 backdrop-blur-xl", className)}>
      {children}
    </div>
  );
}

function IconButton({
  label,
  active,
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string; active?: boolean }) {
  return (
    <Tooltip label={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "grid size-9 place-items-center rounded-[12px] text-white/55 transition-colors duration-[var(--duration-fast)] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-accent [&_svg]:size-[18px]",
          active && "bg-white/[0.1] text-white",
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function Toolbar() {
  const { step, setStep } = useEditor();
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 lg:p-5">
      <div className="pointer-events-auto flex items-center gap-2">
        <Group className="px-1">
          <Link href="/" className="flex items-center gap-2 rounded-[12px] px-2 py-1.5" aria-label="Stickaah home">
            {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG logo */}
            <img
              src="/brand/stickaah-logo.svg"
              alt="Stickaah"
              width={91}
              height={28}
              className="h-7 w-auto -rotate-3 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-105 hover:rotate-0"
            />
          </Link>
        </Group>
        <Group className="hidden md:flex">
          {STEPS.map((s, i) => {
            const { label, icon: Icon } = STEP_META[s];
            return (
              <IconButton key={s} label={`${i + 1}. ${label}`} active={step === s} onClick={() => setStep(s)}>
                <Icon aria-hidden />
              </IconButton>
            );
          })}
        </Group>
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <Group>
          <Link href="/style-guide" aria-label="Style guide" className="grid size-9 place-items-center rounded-[12px] text-white/55 hover:bg-white/[0.06] hover:text-white [&_svg]:size-[18px]">
            <Palette aria-hidden />
          </Link>
          <a href="https://github.com/tejaspawar17/stickaah" target="_blank" rel="noreferrer" aria-label="Source code on GitHub" className="grid size-9 place-items-center rounded-[12px] text-white/55 hover:bg-white/[0.06] hover:text-white [&_svg]:size-[18px]">
            <Code aria-hidden />
          </a>
        </Group>
      </div>
    </div>
  );
}
