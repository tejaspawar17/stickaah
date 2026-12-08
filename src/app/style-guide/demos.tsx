"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, Panel, PanelSection } from "@/components/ui/panel";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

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
                <Slider aria-label="Demo slider" min={2} max={12} value={value} onValueChange={setValue} formatValue={(v) => `${v} mm`} />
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

    </>
  );
}
