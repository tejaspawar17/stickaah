"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/**
 * Centred on desktop, a bottom sheet on phones. Focus stays inside, the
 * background dims and blurs, Escape closes it.
 */
export function DialogContent({
  title,
  description,
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  title: string;
  description?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm animate-in fade-in-0 duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <DialogPrimitive.Content
        className={cn(
          "glass-thick fixed z-50 flex flex-col gap-4 p-5 outline-none",
          // phone: bottom sheet
          "inset-x-0 bottom-0 rounded-t-[var(--radius-xl)] pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-300 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom",
          // desktop: centred card
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(440px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-xl)] sm:slide-in-from-bottom-0 sm:zoom-in-95 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=closed]:zoom-out-95",
          className,
        )}
        {...props}
      >
        <div className="mx-auto -mt-2 h-1 w-9 rounded-full bg-white/20 sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DialogPrimitive.Title className="font-[family-name:var(--font-display)] text-title-3">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="text-footnote text-muted">{description}</DialogPrimitive.Description>
            ) : (
              <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[0.07] text-muted transition-colors outline-none hover:bg-white/[0.12] hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&_svg]:size-4"
          >
            <XIcon />
          </DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
