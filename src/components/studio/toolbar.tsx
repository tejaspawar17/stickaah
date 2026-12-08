"use client";

import Link from "next/link";
import { GithubLogoIcon, PaletteIcon } from "@phosphor-icons/react";
import { IconButton } from "@/components/ui/icon-button";
import { STEPS, useEditor } from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import { STEP_META } from "@/components/editor/editor-meta";

function Group({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("glass-thick flex items-center gap-0.5 rounded-[var(--radius-lg)] p-1", className)}>{children}</div>;
}

export function Toolbar() {
  const { step, setStep } = useEditor();
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 lg:p-5">
      <div className="pointer-events-auto flex items-center gap-2">
        <Group className="px-1">
          <Link href="/" className="flex items-center gap-2 rounded-[var(--radius-md)] px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]" aria-label="Stickaah home">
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
              <IconButton key={s} label={label} shortcut={[String(i + 1)]} active={step === s} onClick={() => setStep(s)}>
                <Icon aria-hidden />
              </IconButton>
            );
          })}
        </Group>
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <Group>
          <Link href="/style-guide" aria-label="Style guide" className="grid size-9 place-items-center rounded-[var(--radius-md)] text-muted transition-colors outline-none hover:bg-white/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&_svg]:size-[18px]">
            <PaletteIcon aria-hidden />
          </Link>
          <a href="https://github.com/tejaspawar17/stickaah" target="_blank" rel="noreferrer" aria-label="Source code on GitHub" className="grid size-9 place-items-center rounded-[var(--radius-md)] text-muted transition-colors outline-none hover:bg-white/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&_svg]:size-[18px]">
            <GithubLogoIcon aria-hidden />
          </a>
        </Group>
      </div>
    </div>
  );
}
