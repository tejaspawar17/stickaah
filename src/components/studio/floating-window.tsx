"use client";

import * as React from "react";
import { motion, useDragControls } from "motion/react";
import { DotsSixVerticalIcon } from "@phosphor-icons/react";
import { useSpring } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

/**
 * A rounded tool window with a drag handle, in the style of node-based
 * design tools. Dragging is desktop only; on phones windows stay in flow.
 */
export function FloatingWindow({
  title,
  actions,
  children,
  className,
  bodyClassName,
  draggable = true,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  draggable?: boolean;
}) {
  const controls = useDragControls();
  const smooth = useSpring("smooth");
  const [canDrag, setCanDrag] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (pointer: fine)");
    const update = () => setCanDrag(draggable && mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [draggable]);

  return (
    <motion.section
      drag={canDrag}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      whileDrag={{ scale: 1.01, zIndex: 30 }}
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={smooth}
      aria-label={title}
      className={cn(
        "glass relative flex min-h-0 flex-col overflow-hidden rounded-[var(--window-radius)]",
        className,
      )}
    >
      <header
        onPointerDown={(e) => canDrag && controls.start(e)}
        className={cn(
          "relative flex h-11 shrink-0 items-center justify-center px-[var(--window-pad)] select-none",
          canDrag && "cursor-grab active:cursor-grabbing",
        )}
      >
        <DotsSixVerticalIcon aria-hidden className="absolute left-[var(--window-pad)] size-3.5 text-subtle" />
        <h2 className="text-footnote font-medium text-foreground">{title}</h2>
        {actions ? <div className="absolute right-[calc(var(--window-pad)-6px)] flex items-center gap-1">{actions}</div> : null}
      </header>
      <div className={cn("relative min-h-0 flex-1", bodyClassName)}>{children}</div>
    </motion.section>
  );
}
