"use client";

import * as React from "react";
import { RadioGroup as RadioPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * One choice from many, as tiles (the finish picker, objects).
 * Arrow keys move between options; the chosen one gets the lime ring.
 */
export function RadioCards({ className, ...props }: React.ComponentProps<typeof RadioPrimitive.Root>) {
  return <RadioPrimitive.Root className={cn("flex gap-1.5", className)} {...props} />;
}

export function RadioCard({ className, ...props }: React.ComponentProps<typeof RadioPrimitive.Item>) {
  return (
    <RadioPrimitive.Item
      className={cn(
        "flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] bg-surface-field p-1.5 pr-3 text-footnote font-medium whitespace-nowrap text-muted shadow-[inset_0_0_0_1px_var(--border-hairline)] transition-[background-color,color,box-shadow,transform] duration-300 ease-[var(--ease-standard)] outline-none select-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 data-[state=checked]:bg-[var(--surface-selected)] data-[state=checked]:text-foreground data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]",
        className,
      )}
      {...props}
    />
  );
}
