"use client";

import * as React from "react";
import { motion } from "motion/react";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import { useSpring } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

/**
 * Segmented control: Radix ToggleGroup (single choice, arrow keys) with a
 * pill that slides to the chosen option on the "snappy" spring.
 */
type Ctx = { value: string | undefined; pillId: string };
const SegmentContext = React.createContext<Ctx>({ value: undefined, pillId: "" });

export function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  const pillId = React.useId();
  const value = props.type === "single" ? (props.value ?? undefined) : undefined;
  return (
    <SegmentContext.Provider value={{ value, pillId }}>
      <ToggleGroupPrimitive.Root
        data-slot="toggle-group"
        className={cn(
          "inline-flex gap-0.5 rounded-[var(--radius-md)] bg-surface-field p-0.5 shadow-[inset_0_0_0_1px_var(--border-hairline)]",
          className,
        )}
        {...props}
      />
    </SegmentContext.Provider>
  );
}

export function ToggleGroupItem({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const ctx = React.useContext(SegmentContext);
  const spring = useSpring("snappy");
  const active = ctx.value === value;
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      value={value}
      className={cn(
        "relative inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius-md)-2px)] px-3 text-footnote font-medium text-muted transition-[color,transform] duration-200 outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.96] data-[state=on]:text-foreground [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      {active && (
        <motion.span
          layoutId={ctx.pillId}
          transition={spring}
          className="absolute inset-0 rounded-[inherit] bg-[var(--gray-80)] shadow-[0_1px_2px_rgb(0_0_0/0.4),inset_0_0_0_0.5px_rgb(255_255_255/0.12)]"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </ToggleGroupPrimitive.Item>
  );
}
