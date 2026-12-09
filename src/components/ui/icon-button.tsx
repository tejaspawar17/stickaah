"use client";

import * as React from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** Icon-only button with a tooltip. `active` marks the current tool. */
export function IconButton({
  label,
  shortcut,
  active,
  side = "bottom",
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  label: string;
  shortcut?: string[];
  active?: boolean;
  side?: "top" | "right" | "bottom" | "left";
}) {
  return (
    <Tooltip label={label} shortcut={shortcut} side={side}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "grid size-9 cursor-pointer place-items-center rounded-[var(--radius-md)] text-muted transition-[background-color,color,transform] duration-300 ease-[var(--ease-standard)] outline-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.92] [&_svg]:size-[18px]",
          active && "bg-[var(--surface-selected)] text-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}
