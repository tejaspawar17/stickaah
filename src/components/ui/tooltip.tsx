"use client";

import * as React from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;

/** Short label, optionally with a keyboard shortcut shown as keycaps. */
export function Tooltip({
  label,
  shortcut,
  side = "right",
  children,
}: {
  label: string;
  shortcut?: string[];
  side?: "top" | "right" | "bottom" | "left";
  children: React.ReactNode;
}) {
  return (
    <TooltipPrimitive.Root delayDuration={300}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          collisionPadding={8}
          className={cn(
            "glass-subtle z-50 flex items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-caption font-medium text-foreground",
            "origin-[var(--radix-tooltip-content-transform-origin)] animate-in fade-in-0 zoom-in-95 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          )}
        >
          {label}
          {shortcut ? (
            <span className="flex gap-0.5">
              {shortcut.map((k) => (
                <kbd key={k} className="rounded-[4px] bg-white/10 px-1 font-sans text-[10px] text-muted">
                  {k}
                </kbd>
              ))}
            </span>
          ) : null}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
