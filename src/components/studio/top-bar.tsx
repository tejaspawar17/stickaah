"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DownloadSimpleIcon, GithubLogoIcon, KeyboardIcon, PaletteIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useEditor } from "@/lib/editor-store";

const SHORTCUTS: [string, string][] = [
  ["1–9", "Pick a finish"],
  ["← →", "Previous or next finish"],
  ["O", "Sticker or on an object"],
  ["U", "Add your art"],
  ["A", "Show flat artwork"],
  ["S", "Export"],
];

function Shortcuts() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton label="Keyboard shortcuts" className="size-8 [&_svg]:size-4">
          <KeyboardIcon />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <div className="mb-2 text-footnote font-medium">Keyboard shortcuts</div>
        <dl className="flex flex-col gap-1.5">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between text-caption">
              <dt className="text-muted">{d}</dt>
              <dd className="rounded-[4px] bg-surface-field px-1.5 py-0.5 font-mono text-foreground">{k}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Figma-style top bar: flush, one row. Left is the app and the file, right
 * is help. Every sticker control lives in the inspector instead.
 * On phones, Export moves here because the bottom sheet has no footer.
 */
export function TopBar({ onSave }: { onSave: () => void }) {
  const { artName } = useEditor();
  const router = useRouter();
  return (
    <header className="flex h-12 items-center justify-between gap-2 border-b border-border-subtle bg-surface-base/90 px-2 backdrop-blur-xl lg:px-3">
      <div className="flex min-w-0 items-center gap-1">
        <Link
          href="/"
          aria-label="Stickaah home"
          className="shrink-0 rounded-[var(--radius-sm)] px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG logo */}
          <img src="/brand/stickaah-logo.svg" alt="Stickaah" width={78} height={24} className="h-6 w-auto -rotate-3 transition-transform duration-500 ease-[var(--ease-standard)] hover:scale-105 hover:rotate-0" />
        </Link>
        <span aria-hidden className="mx-1.5 h-5 w-px bg-border-subtle" />
        <div className="min-w-0 truncate text-footnote">
          <span className="text-subtle">Drafts / </span>
          <span className="text-foreground">{artName}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <IconButton label="Style guide" className="hidden size-8 sm:grid [&_svg]:size-4" onClick={() => router.push("/style-guide")}>
          <PaletteIcon />
        </IconButton>
        <IconButton label="Source code" className="hidden size-8 sm:grid [&_svg]:size-4" onClick={() => window.open("https://github.com/tejaspawar17/stickaah", "_blank", "noopener")}>
          <GithubLogoIcon />
        </IconButton>
        <span className="hidden lg:block">
          <Shortcuts />
        </span>
        <Button variant="primary" size="xs" className="ml-1 lg:hidden" onClick={onSave}>
          <DownloadSimpleIcon /> Export
        </Button>
      </div>
    </header>
  );
}
