"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, Panel, PanelSection } from "@/components/ui/panel";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SampleSticker, stickerMask } from "@/components/editor/sample-sticker";
import { TiltSticker } from "@/components/editor/tilt-sticker";
import { FINISHES, type Finish } from "@/lib/editor-store";
import { FINISH_LABEL } from "@/components/editor/step-panels";

export function StyleGuideDemos() {
  const [value, setValue] = React.useState([6]);
  const [size, setSize] = React.useState("md");
  return (
    <>
      <section className="flex flex-col gap-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Components</h2>
        <Panel className="flex flex-col gap-6 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" disabled>Disabled</Button>
            <Button variant="secondary" size="icon" aria-label="Sparkles"><Sparkles /></Button>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <ToggleGroup type="single" value={size} onValueChange={(v) => v && setSize(v)} aria-label="Size">
              <ToggleGroupItem value="sm">Small</ToggleGroupItem>
              <ToggleGroupItem value="md">Medium</ToggleGroupItem>
              <ToggleGroupItem value="lg">Large</ToggleGroupItem>
            </ToggleGroup>
            <div className="w-64">
              <PanelSection title="Slider" hint={`${value[0]} mm`} className="p-0">
                <Slider aria-label="Demo slider" min={2} max={12} value={value} onValueChange={setValue} />
              </PanelSection>
            </div>
          </div>
          <div className="grid max-w-md grid-cols-3 gap-2">
            <Chip active>Active chip</Chip>
            <Chip>Chip</Chip>
            <Chip disabled>Disabled</Chip>
          </div>
        </Panel>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Finishes</h2>
        <p className="-mt-3 text-sm text-muted">Move your cursor over each sticker. These are 2D previews; WebGL versions replace them in step 2.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {FINISHES.map((f: Finish) => (
            <Panel key={f} className="canvas-grid flex flex-col items-center gap-2 p-4">
              <TiltSticker finish={f} mask={stickerMask(14)} className="w-full">
                <SampleSticker borderPx={14} />
              </TiltSticker>
              <span className="text-sm font-medium">{FINISH_LABEL[f]}</span>
            </Panel>
          ))}
        </div>
      </section>
    </>
  );
}
