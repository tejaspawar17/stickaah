"use client";

import * as React from "react";
import { motion } from "motion/react";
import { SPRING_USE, useSpring, type SpringName } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

const Code = ({ children }: { children: React.ReactNode }) => (
  <code className="font-mono text-caption text-subtle">{children}</code>
);

/** A busy sticker-ish backdrop so glass blur is visible. */
function Backdrop({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-xl)] bg-surface-sunken p-6 sm:p-10", className)}>
      <div aria-hidden className="absolute inset-0">
        <div className="absolute top-6 left-[8%] size-40 rotate-12 rounded-[40%] bg-sticker-pink" />
        <div className="absolute top-24 left-[42%] size-36 -rotate-6 rounded-full bg-sticker-lemon" />
        <div className="absolute right-[6%] bottom-4 size-44 rotate-6 rounded-[30%] bg-sticker-cobalt" />
        <div className="absolute bottom-10 left-[20%] h-16 w-56 -rotate-12 rounded-full bg-sticker-teal" />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

export function GlassDemo() {
  const levels = [
    ["glass-subtle", "Subtle", "Menus, popovers, tooltips"],
    ["glass", "Regular", "Floating windows"],
    ["glass-thick", "Thick", "Dock and bottom sheet"],
  ] as const;
  return (
    <Backdrop>
      <div className="grid gap-4 sm:grid-cols-3">
        {levels.map(([cls, name, use]) => (
          <div key={cls} className={cn(cls, "flex h-40 flex-col justify-end gap-1 rounded-[var(--window-radius)] p-4")}>
            <div className="text-headline font-semibold">{name}</div>
            <div className="text-footnote text-muted">{use}</div>
            <Code>.{cls}</Code>
          </div>
        ))}
      </div>
    </Backdrop>
  );
}

export function ElevationDemo() {
  return (
    <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="flex flex-col gap-3">
          <div
            className="h-24 rounded-[var(--radius-lg)] border border-hairline bg-surface-raised"
            style={{ boxShadow: n ? `var(--elevation-${n})` : "none" }}
          />
          <Code>{n ? `elevation-${n}` : "flat"}</Code>
        </div>
      ))}
    </div>
  );
}

const TYPE = [
  ["text-title-1", "Title 1", "34 / 40", "font-[family-name:var(--font-display)] font-extrabold tracking-tight"],
  ["text-title-2", "Title 2", "28 / 34", "font-[family-name:var(--font-display)] font-bold tracking-tight"],
  ["text-title-3", "Title 3", "22 / 28", "font-semibold"],
  ["text-headline", "Headline", "17 / 24", "font-semibold"],
  ["text-body", "Body", "15 / 22", ""],
  ["text-footnote", "Footnote", "13 / 18", "text-muted"],
  ["text-caption", "Caption", "11 / 14", "text-muted"],
] as const;

export function TypeDemo() {
  return (
    <div className="flex flex-col divide-y divide-hairline">
      {TYPE.map(([cls, name, size, extra]) => (
        <div key={cls} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-6">
          <div className="w-40 shrink-0">
            <Code>
              {cls} · {size}
            </Code>
          </div>
          <div className={cn(cls, extra)}>{name}: peel, stick, bomb</div>
        </div>
      ))}
    </div>
  );
}

export function SpaceDemo() {
  return (
    <div className="flex flex-wrap items-end gap-4">
      {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
        <div key={n} className="flex flex-col items-center gap-2">
          <div className="rounded-sm bg-accent" style={{ width: `var(--space-${n})`, height: `var(--space-${n})` }} />
          <Code>{n * 4}</Code>
        </div>
      ))}
    </div>
  );
}

export function RadiusDemo() {
  return (
    <div className="flex flex-wrap items-end gap-6">
      {["sm", "md", "lg", "xl"].map((n) => (
        <div key={n} className="flex flex-col items-center gap-2">
          <div className="size-20 border-2 border-accent" style={{ borderRadius: `var(--radius-${n})` }} />
          <Code>radius-{n}</Code>
        </div>
      ))}
    </div>
  );
}

function SpringCard({ name }: { name: SpringName }) {
  const transition = useSpring(name);
  const [on, setOn] = React.useState(false);
  return (
    <button
      type="button"
      onClick={() => setOn((v) => !v)}
      className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 text-left outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent"
    >
      <div className="flex h-24 items-center justify-center">
        <motion.div
          className="size-14 rounded-[var(--radius-md)] bg-accent"
          animate={on ? { scale: 1.35, rotate: 90 } : { scale: 1, rotate: 0 }}
          transition={transition}
        />
      </div>
      <div>
        <div className="text-headline font-semibold capitalize">{name}</div>
        <div className="text-footnote text-muted">{SPRING_USE[name]}</div>
        <div className="mt-1 text-caption text-subtle">Click to play</div>
      </div>
    </button>
  );
}

export function SpringDemo() {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {(["snappy", "smooth", "bouncy"] as const).map((n) => (
        <SpringCard key={n} name={n} />
      ))}
    </div>
  );
}
