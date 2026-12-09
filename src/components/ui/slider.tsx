"use client";

import * as React from "react";
import { Slider as SliderPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * Radix Slider (behaviour) with Stickaah styling:
 * - thumb and fill glide to each new value instead of jumping between steps
 * - thumb grows while held, and a value bubble appears while dragging or focused
 */
export function Slider({
  className,
  formatValue,
  size = "md",
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** sm: dense inspector rows (thin track, small thumb) */
  size?: "sm" | "md";
  /** Text for the value bubble. Leave out to hide the bubble. */
  formatValue?: (v: number) => string;
}) {
  const values = props.value ?? props.defaultValue ?? [];
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn(
        size === "sm" && "[--slider-track-height:4px] [--slider-thumb-size:14px]",
        "group/slider relative flex h-6 w-full touch-none items-center select-none data-[disabled]:opacity-40",
        // Radix positions the thumb wrapper and the fill with left/right: ease those
        "[&>span:not(:first-child)]:transition-[left] [&>span:not(:first-child)]:duration-150 [&>span:not(:first-child)]:ease-[var(--ease-standard)]",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-[var(--slider-track-height)] w-full grow overflow-hidden rounded-full bg-[var(--gray-80)]">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-accent transition-[left,right] duration-150 ease-[var(--ease-standard)]" />
      </SliderPrimitive.Track>
      {values.map((v, i) => (
        <SliderPrimitive.Thumb
          key={i}
          aria-label={props["aria-label"]}
          className="peer relative block size-[var(--slider-thumb-size)] cursor-grab rounded-full bg-foreground shadow-[0_1px_3px_rgb(0_0_0/0.5),0_0_0_0.5px_rgb(0_0_0/0.2)] transition-transform duration-300 ease-[var(--ease-standard)] outline-none hover:scale-110 focus-visible:ring-4 focus-visible:ring-accent/40 active:scale-125 active:cursor-grabbing"
        >
          {formatValue ? (
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 translate-y-1 scale-90 rounded-[var(--radius-sm)] bg-foreground px-1.5 py-0.5 font-mono text-caption whitespace-nowrap text-background opacity-0 transition-[opacity,transform] duration-150 group-active/slider:translate-y-0 group-active/slider:scale-100 group-active/slider:opacity-100 group-has-[:focus-visible]/slider:translate-y-0 group-has-[:focus-visible]/slider:scale-100 group-has-[:focus-visible]/slider:opacity-100">
              {formatValue(v)}
            </span>
          ) : null}
        </SliderPrimitive.Thumb>
      ))}
    </SliderPrimitive.Root>
  );
}
