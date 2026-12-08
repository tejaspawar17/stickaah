"use client";

import * as React from "react";
import { DropdownMenu as Menu } from "radix-ui";
import { CheckIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

export function DropdownMenuContent({
  className,
  sideOffset = 8,
  ...props
}: React.ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn(
          "glass-subtle z-50 min-w-48 rounded-[var(--radius-md)] p-1 text-body outline-none",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)] animate-in fade-in-0 zoom-in-95 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          className,
        )}
        {...props}
      />
    </Menu.Portal>
  );
}

const itemClass =
  "relative flex h-9 cursor-pointer items-center gap-2.5 rounded-[calc(var(--radius-md)-4px)] px-2.5 text-footnote text-foreground outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-white/[0.09] [&_svg]:size-4 [&_svg]:text-muted";

export function DropdownMenuItem({
  className,
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof Menu.Item> & { shortcut?: string }) {
  return (
    <Menu.Item className={cn(itemClass, className)} {...props}>
      {children}
      {shortcut ? <span className="ml-auto text-caption text-subtle">{shortcut}</span> : null}
    </Menu.Item>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem className={cn(itemClass, "pr-8", className)} {...props}>
      {children}
      <Menu.ItemIndicator className="absolute right-2.5">
        <CheckIcon className="!text-accent" />
      </Menu.ItemIndicator>
    </Menu.RadioItem>
  );
}

export function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof Menu.Label>) {
  return (
    <Menu.Label
      className={cn("px-2.5 pt-2 pb-1 text-caption font-semibold tracking-wider text-subtle uppercase", className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className={cn("mx-1 my-1 h-px bg-hairline", className)} {...props} />;
}
