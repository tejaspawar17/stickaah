"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  GithubLogoIcon,
  ImageSquareIcon,
  PaletteIcon,
  ScissorsIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip } from "@/components/ui/tooltip";
import { OBJECTS, useEditor, type BombObject, type View } from "@/lib/editor-store";
import { OBJECT_META } from "@/components/editor/editor-meta";
import { cn } from "@/lib/utils";
import { SaveDialog } from "./save-dialog";

function Bar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("glass-thick flex items-center gap-1 rounded-[var(--radius-bar)] p-1", className)}>{children}</div>;
}

function AdjustCut() {
  const s = useEditor();
  return (
    <Popover>
      <Tooltip label="Adjust cut" shortcut={["C"]} side="bottom">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="h-9 rounded-[var(--radius-md)]" data-shortcut="c" aria-label="Adjust cut">
            <ScissorsIcon /> <span className="hidden sm:inline">Adjust cut</span>
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="text-headline font-medium">Adjust cut</div>
          <Button variant="ghost" size="sm" onClick={s.resetCut}>
            <ArrowCounterClockwiseIcon /> Reset
          </Button>
        </div>
        <label className="flex flex-col gap-2 text-footnote text-muted">
          <span className="flex justify-between">
            White border <span className="font-mono text-caption text-foreground">{s.borderMm} mm</span>
          </span>
          <Slider aria-label="White border" min={2} max={12} step={1} value={[s.borderMm]} onValueChange={([v]) => s.setBorderMm(v)} formatValue={(v) => `${v} mm`} />
        </label>
        <label className="flex flex-col gap-2 text-footnote text-muted">
          <span className="flex justify-between">
            Outline smoothing <span className="font-mono text-caption text-foreground">{s.smoothing}%</span>
          </span>
          <Slider aria-label="Outline smoothing" min={0} max={100} step={5} value={[s.smoothing]} onValueChange={([v]) => s.setSmoothing(v)} formatValue={(v) => `${v}%`} />
        </label>
        <p className="text-caption text-subtle">The cut is made automatically. These are for fine-tuning.</p>
      </PopoverContent>
    </Popover>
  );
}

function ViewSwitch() {
  const { view, setView, object, setObject } = useEditor();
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
      {view === "object" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" aria-label={`Object: ${OBJECT_META[object].label}`} className="h-8 animate-in fade-in-0 zoom-in-95 duration-300">
              <span aria-hidden>{OBJECT_META[object].emoji}</span>
              <span className="hidden sm:inline">{OBJECT_META[object].label}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center">
            <DropdownMenuLabel>Stick it on</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={object} onValueChange={(v) => setObject(v as BombObject)}>
              {OBJECTS.map((o) => (
                <DropdownMenuRadioItem key={o} value={o}>
                  <span aria-hidden>{OBJECT_META[o].emoji}</span> {OBJECT_META[o].label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </Bar>
  );
}

export function TopBar({ onAddArt, saveOpen, setSaveOpen }: { onAddArt: () => void; saveOpen: boolean; setSaveOpen: (v: boolean) => void }) {
  const { showArtwork, toggleArtwork } = useEditor();
  const router = useRouter();
  return (
    <header className="pointer-events-none relative flex flex-col gap-2 p-3 lg:p-5">
      <div className="flex items-start justify-between gap-2">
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

        <div className="pointer-events-auto flex items-center gap-2">
          <Bar>
            <Tooltip label="Add your art" shortcut={["U"]} side="bottom">
              <Button variant="ghost" size="sm" className="h-9 rounded-[var(--radius-md)]" onClick={onAddArt} aria-label="Add art">
                <ImageSquareIcon /> <span className="hidden sm:inline">Add art</span>
              </Button>
            </Tooltip>
            <AdjustCut />
          </Bar>
          <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" className="h-[46px] rounded-[var(--radius-bar)] px-4">
                <DownloadSimpleIcon /> Save
              </Button>
            </DialogTrigger>
            <SaveDialog />
          </Dialog>
        </div>
      </div>
      <div className="pointer-events-auto flex justify-center md:hidden">
        <ViewSwitch />
      </div>
    </header>
  );
}
