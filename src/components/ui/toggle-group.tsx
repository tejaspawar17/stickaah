"use client";

import * as React from "react";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn(
        "inline-flex gap-1 rounded-[var(--radius-md)] border border-border bg-surface-sunken p-1",
        className,
      )}
      {...props}
    />
  );
}

export function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-medium text-muted transition-colors duration-[var(--duration-fast)] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent data-[state=on]:bg-surface-raised data-[state=on]:text-foreground data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)] [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}
