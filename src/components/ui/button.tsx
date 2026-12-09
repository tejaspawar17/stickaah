import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Button. Lime (primary) is reserved for the one main action on a screen.
 * Presses shrink slightly and spring back.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-medium whitespace-nowrap select-none transition-[background-color,color,box-shadow,transform,opacity] duration-300 ease-[var(--ease-standard)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_1px_2px_rgb(0_0_0/0.4)] hover:brightness-105",
        secondary:
          "bg-surface-field text-foreground shadow-[inset_0_0_0_1px_var(--border-hairline)] hover:bg-surface-field-hover",
        ghost: "text-muted hover:bg-surface-field-hover hover:text-foreground",
        outline: "text-foreground shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-surface-field",
        danger: "bg-danger/15 text-danger hover:bg-danger/25",
      },
      size: {
        sm: "h-8 rounded-[var(--radius-sm)] px-3 text-footnote [&_svg]:size-3.5",
        md: "h-10 rounded-[var(--radius-md)] px-4 text-body [&_svg]:size-4",
        lg: "h-12 rounded-[var(--radius-md)] px-5 text-headline [&_svg]:size-5",
        icon: "size-10 rounded-[var(--radius-md)] [&_svg]:size-[18px]",
        "icon-sm": "size-8 rounded-[var(--radius-sm)] [&_svg]:size-4",
        /* Dense inspector rows, Figma-sized */
        xs: "h-7 rounded-[var(--radius-sm)] px-2.5 text-caption [&_svg]:size-3.5",
        "icon-xs": "size-7 rounded-[var(--radius-sm)] [&_svg]:size-3.5",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { buttonVariants };
