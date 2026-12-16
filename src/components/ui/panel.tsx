import * as React from "react";
import { cn } from "@/lib/utils";

/** A flat card on the page. For floating things, use the glass utilities. */
export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] bg-surface shadow-[inset_0_0_0_1px_var(--border-hairline)]",
        className,
      )}
      {...props}
    />
  );
}

export function PanelSection({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-3 p-4", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-caption font-semibold tracking-wider text-subtle uppercase">{title}</h3>
        {hint ? <span className="text-caption text-subtle">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * A selectable tile (finish, object). Selected = lime ring, the single
 * accent marking the current choice.
 */
export function Chip({
  className,
  active,
  ...props
}: React.ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-active={active || undefined}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] bg-surface-field p-1.5 pr-3 text-footnote font-medium text-muted shadow-[inset_0_0_0_1px_var(--border-hairline)] transition-[background-color,color,box-shadow,transform] duration-300 ease-[var(--ease-standard)] outline-none select-none hover:bg-surface-field-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 data-[active]:bg-[var(--surface-selected)] data-[active]:text-foreground data-[active]:shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]",
        className,
      )}
      {...props}
    />
  );
}

/** Small square colour preview inside a chip. */
export function Swatch({ background, className }: { background: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-7 shrink-0 rounded-[calc(var(--radius-md)-4px)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]", className)}
      style={{ background }}
    />
  );
}
