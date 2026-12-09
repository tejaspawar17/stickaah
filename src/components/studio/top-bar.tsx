"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GithubLogoIcon, KeyboardIcon, PaletteIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip } from "@/components/ui/tooltip";
import { useEditor, type View } from "@/lib/editor-store";
import { cn } from "@/lib/utils";

function Bar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("glass-thick flex items-center gap-1 rounded-[var(--radius-bar)] p-1", className)}>{children}</div>;
}

const SHORTCUTS: [string, string][] = [
  ["1–6", "Pick a finish"],
  ["← →", "Previous or next finish"],
  ["U", "Art"],
  ["F", "Finish window"],
  ["C", "Cut window"],
  ["O", "Objects window"],
  ["S", "Export"],
  ["V", "Sticker or on an object"],
  ["A", "Flat artwork"],
];

function Shortcuts() {
  return (
    <Popover>
      <Tooltip label="Keyboard shortcuts" side="bottom">
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Keyboard shortcuts"
            className="grid size-9 cursor-pointer place-items-center rounded-[var(--radius-md)] text-muted transition-colors outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&_svg]:size-[18px]"
          >
            <KeyboardIcon />
          </button>
        </PopoverTrigger>
      </Tooltip>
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

function ViewSwitch() {
  const { view, setView } = useEditor();
  return (
    <Bar>
      <ToggleGroup
        type="single"
        value={view}
        onValueChange={(v) => v && setView(v as View)}
        aria-label="View"
        className="bg-transparent shadow-none"
      >
        <ToggleGroupItem value="sticker">Sticker</ToggleGroupItem>
        <ToggleGroupItem value="object">On an object</ToggleGroupItem>
      </ToggleGroup>
    </Bar>
  );
}

export function TopBar() {
  const { showArtwork, toggleArtwork } = useEditor();
  const router = useRouter();
  return (
    <header className="pointer-events-none relative flex flex-col gap-[var(--gap)] p-[var(--edge)]">
      <div className="flex items-start justify-between gap-[var(--gap)]">
        <div className="pointer-events-auto flex items-center gap-2">
          <Bar className="px-1">
            <Link href="/" aria-label="Stickaah home" className="rounded-[var(--radius-md)] px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG logo */}
              <img src="/brand/stickaah-logo.svg" alt="Stickaah" width={91} height={28} className="h-7 w-auto -rotate-3 transition-transform duration-500 ease-[var(--ease-standard)] hover:scale-105 hover:rotate-0" />
            </Link>
          </Bar>
          <Bar className="hidden lg:flex">
            <IconButton label={showArtwork ? "Hide flat artwork" : "Show flat artwork"} shortcut={["A"]} active={showArtwork} onClick={toggleArtwork}>
              <SidebarSimpleIcon />
            </IconButton>
            <IconButton label="Style guide" onClick={() => router.push("/style-guide")}>
              <PaletteIcon />
            </IconButton>
            <IconButton label="Source code" onClick={() => window.open("https://github.com/tejaspawar17/stickaah", "_blank", "noopener")}>
              <GithubLogoIcon />
            </IconButton>
          </Bar>
        </div>

        {/* Centre on desktop; drops to its own row on phones */}
        <div className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 md:block">
          <ViewSwitch />
        </div>

        <div className="pointer-events-auto hidden items-center gap-2 lg:flex">
          <Bar>
            <Shortcuts />
          </Bar>
        </div>
      </div>
      <div className="pointer-events-auto flex justify-center md:hidden">
        <ViewSwitch />
      </div>
    </header>
  );
}
