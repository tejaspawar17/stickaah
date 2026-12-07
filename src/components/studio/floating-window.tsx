"use client";

import * as React from "react";
import { motion, useDragControls } from "motion/react";
import { GripVertical } from "lucide-react";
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
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      aria-label={title}
      className={cn(
        "relative flex min-h-0 flex-col overflow-hidden rounded-[22px] border border-white/[0.06] bg-[#1b1b1d]/95 shadow-[0_24px_80px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl",
        className,
      )}
    >
      <header
        onPointerDown={(e) => canDrag && controls.start(e)}
        className={cn(
          "relative flex h-10 shrink-0 items-center justify-center px-3 select-none",
          canDrag && "cursor-grab active:cursor-grabbing",
        )}
      >
        <GripVertical aria-hidden className="absolute left-3 size-3.5 text-white/25" />
        <h2 className="text-[13px] font-medium text-white/85">{title}</h2>
        {actions ? <div className="absolute right-2 flex items-center gap-1">{actions}</div> : null}
      </header>
      <div className={cn("relative min-h-0 flex-1", bodyClassName)}>{children}</div>
    </motion.section>
  );
}
