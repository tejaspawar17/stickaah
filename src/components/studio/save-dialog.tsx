"use client";

import * as React from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { DialogContent } from "@/components/ui/dialog";
import { RadioCard, RadioCards } from "@/components/ui/radio-cards";

const FORMATS = [
  ["png", "PNG to print", "300 DPI, transparent background"],
  ["pdf", "PDF with cut line", "For print shops and cutting machines"],
  ["svg", "Cut line SVG", "Cricut, Silhouette"],
  ["glb", "3D model", "GLB for Blender, Spline or AR"],
  ["story", "Instagram story", "1080 × 1920 image"],
] as const;

/** Moment 3: save or share. Downloads arrive in a later round. */
export function SaveDialog() {
  const [format, setFormat] = React.useState<string>("png");
  return (
    <DialogContent title="Save your sticker" description="Pick a format. Everything is free.">
      <RadioCards aria-label="Format" value={format} onValueChange={setFormat} className="flex-col">
        {FORMATS.map(([v, t, sub]) => (
          <RadioCard key={v} value={v} className="justify-start p-3">
            <span className="flex flex-col items-start">
              <span>{t}</span>
              <span className="text-caption font-normal text-subtle">{sub}</span>
            </span>
          </RadioCard>
        ))}
      </RadioCards>
      <Button variant="primary" size="lg" disabled title="Downloads arrive in a later round">
        <DownloadSimpleIcon /> Download (coming soon)
      </Button>
    </DialogContent>
  );
}
