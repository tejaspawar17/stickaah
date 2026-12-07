import * as React from "react";
import { cn } from "@/lib/utils";

export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] border border-border bg-surface",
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
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
          {title}
        </h3>
        {hint ? <span className="text-xs text-subtle">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function Chip({
  className,
  active,
  ...props
}: React.ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      data-active={active || undefined}
      className={cn(
        "flex flex-col items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface-sunken p-2 text-xs text-muted transition-[border-color,color,transform] duration-[var(--duration-fast)] outline-none hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.97] data-[active]:border-accent data-[active]:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
