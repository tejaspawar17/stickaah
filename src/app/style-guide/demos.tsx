"use client";

import * as React from "react";
import {
  CubeIcon,
  DownloadSimpleIcon,
  GithubLogoIcon,
  PaletteIcon,
  ScissorsIcon,
  SparkleIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Chip, Panel, Swatch } from "@/components/ui/panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioCard, RadioCards } from "@/components/ui/radio-cards";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FINISH_LABEL, FINISH_SWATCH, OBJECT_META } from "@/components/editor/editor-meta";
import { FINISHES, OBJECTS } from "@/lib/editor-store";

const H = "font-[family-name:var(--font-display)] text-title-2";

function Demo({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Panel className="flex flex-col gap-4 p-5">
      <div>
        <h3 className="text-headline font-medium">{title}</h3>
        {note ? <p className="text-footnote text-muted">{note}</p> : null}
      </div>
      {children}
    </Panel>
  );
}

export function StyleGuideDemos() {
  const [border, setBorder] = React.useState([6]);
  const [smooth, setSmooth] = React.useState([60]);
  const [view, setView] = React.useState("sticker");
  const [finish, setFinish] = React.useState("holo");
  const [object, setObject] = React.useState("lemon");
  const [format, setFormat] = React.useState("png");

  return (
    <TooltipProvider>
      <section className="flex flex-col gap-6">
        <div>
          <h2 className={H}>Components</h2>
          <p className="text-footnote text-muted">Radix primitives for behaviour, Stickaah tokens for the look. Every state is live: hover, press, tab through.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Demo title="Buttons" note="Lime is only for the one main action on a screen.">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary"><DownloadSimpleIcon /> Save sticker</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Remove</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm">Small</Button>
              <Button variant="secondary" size="md">Medium</Button>
              <Button variant="secondary" size="lg">Large</Button>
              <Button variant="primary" disabled>Disabled</Button>
              <Button variant="secondary" size="icon" aria-label="Sparkle"><SparkleIcon /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Palette"><PaletteIcon /></Button>
            </div>
          </Demo>

          <Demo title="Icon buttons and tooltips" note="Hover for the label and its keyboard shortcut.">
            <div className="glass-thick flex w-fit items-center gap-0.5 rounded-[var(--radius-lg)] p-1">
              <IconButton label="Upload" shortcut={["1"]} active><UploadSimpleIcon /></IconButton>
              <IconButton label="Cut" shortcut={["2"]}><ScissorsIcon /></IconButton>
              <IconButton label="Finish" shortcut={["3"]}><SparkleIcon /></IconButton>
              <IconButton label="Bomb" shortcut={["4"]}><CubeIcon /></IconButton>
              <IconButton label="Source code"><GithubLogoIcon /></IconButton>
            </div>
          </Demo>

          <Demo title="Segmented control" note="The pill slides on the snappy spring.">
            <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v)} aria-label="View" className="w-fit">
              <ToggleGroupItem value="sticker">Sticker</ToggleGroupItem>
              <ToggleGroupItem value="object">On an object</ToggleGroupItem>
              <ToggleGroupItem value="flat">Flat</ToggleGroupItem>
            </ToggleGroup>
          </Demo>

          <Demo title="Sliders" note="Glide between steps, grow while held, value bubble while dragging.">
            <label className="flex items-center gap-3 text-footnote text-muted">
              <span className="w-14 shrink-0">Border</span>
              <Slider aria-label="Border" min={2} max={12} value={border} onValueChange={setBorder} formatValue={(v) => `${v} mm`} />
              <span className="w-12 text-right font-mono text-caption text-foreground">{border[0]} mm</span>
            </label>
            <label className="flex items-center gap-3 text-footnote text-muted">
              <span className="w-14 shrink-0">Smooth</span>
              <Slider aria-label="Smooth" min={0} max={100} step={5} value={smooth} onValueChange={setSmooth} formatValue={(v) => `${v}%`} />
              <span className="w-12 text-right font-mono text-caption text-foreground">{smooth[0]}%</span>
            </label>
          </Demo>

          <Demo title="Finish picker" note="Radio cards: arrow keys move, the choice gets the lime ring.">
            <RadioCards aria-label="Finish" value={finish} onValueChange={setFinish} className="flex-wrap">
              {FINISHES.slice(0, 6).map((f) => (
                <RadioCard key={f} value={f}>
                  <Swatch background={FINISH_SWATCH[f]} />
                  {FINISH_LABEL[f]}
                </RadioCard>
              ))}
            </RadioCards>
          </Demo>

          <Demo title="Objects and chips">
            <RadioCards aria-label="Object" value={object} onValueChange={setObject} className="flex-wrap">
              {OBJECTS.map((o) => (
                <RadioCard key={o} value={o} className="pl-2.5">
                  <span aria-hidden className="text-lg leading-none">{OBJECT_META[o].emoji}</span>
                  {OBJECT_META[o].label}
                </RadioCard>
              ))}
            </RadioCards>
            <div className="flex flex-wrap gap-2">
              <Chip active className="pl-3">Selected</Chip>
              <Chip className="pl-3">Default</Chip>
              <Chip disabled className="pl-3">Disabled</Chip>
            </div>
          </Demo>

          <Demo title="Popover and menu" note="Subtle glass. Escape or a click outside closes them.">
            <div className="flex flex-wrap gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="secondary"><ScissorsIcon /> Adjust cut</Button>
                </PopoverTrigger>
                <PopoverContent className="flex flex-col gap-3">
                  <div className="text-headline font-medium">Adjust cut</div>
                  <Slider aria-label="Border in popover" min={2} max={12} value={border} onValueChange={setBorder} formatValue={(v) => `${v} mm`} />
                  <p className="text-caption text-subtle">The outline updates live on the sticker.</p>
                </PopoverContent>
              </Popover>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary"><CubeIcon /> Object</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>Stick it on</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={object} onValueChange={setObject}>
                    {OBJECTS.map((o) => (
                      <DropdownMenuRadioItem key={o} value={o}>
                        <span aria-hidden>{OBJECT_META[o].emoji}</span> {OBJECT_META[o].label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem shortcut="⌘R">Reset view</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Demo>

          <Demo title="Dialog" note="A centred card on desktop, a bottom sheet on phones.">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="primary" className="w-fit"><DownloadSimpleIcon /> Save sticker</Button>
              </DialogTrigger>
              <DialogContent title="Save your sticker" description="Pick a format. Everything is free.">
                <RadioCards aria-label="Format" value={format} onValueChange={setFormat} className="flex-col">
                  {[
                    ["png", "PNG to print", "300 DPI, transparent"],
                    ["pdf", "PDF with cut line", "For print shops and cutters"],
                    ["glb", "3D model", "GLB for Blender or Spline"],
                  ].map(([v, t, sub]) => (
                    <RadioCard key={v} value={v} className="justify-start p-3">
                      <span className="flex flex-col items-start">
                        <span>{t}</span>
                        <span className="text-caption font-normal text-subtle">{sub}</span>
                      </span>
                    </RadioCard>
                  ))}
                </RadioCards>
                <DialogClose asChild>
                  <Button variant="primary" size="lg">Download</Button>
                </DialogClose>
              </DialogContent>
            </Dialog>
          </Demo>
        </div>
      </section>
    </TooltipProvider>
  );
}
