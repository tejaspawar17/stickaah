"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { Finish } from "@/lib/editor-store";

const MAX_TILT = 15;

/**
 * Tilts its child toward the pointer and moves a light highlight with it.
 * This is the 2D preview; the WebGL version with real finish shaders
 * replaces it in step 2.
 */
export function TiltSticker({
  finish,
  mask,
  children,
  className,
}: {
  finish: Finish;
  mask?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  const update = React.useCallback((x: number, y: number) => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", `${(0.5 - y) * MAX_TILT * 2}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * MAX_TILT * 2}deg`);
    el.style.setProperty("--lx", `${x * 100}%`);
    el.style.setProperty("--ly", `${y * 100}%`);
  }, []);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    update((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };

  return (
    <div
      className={cn("flex items-center justify-center [perspective:1000px]", className)}
      onPointerMove={onPointerMove}
      onPointerLeave={() => update(0.5, 0.5)}
    >
      <div
        ref={ref}
        className="relative aspect-[400/340] w-full max-w-[420px] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] [transform-style:preserve-3d]"
      >
        {children}
        <FinishOverlay finish={finish} mask={mask} />
      </div>
    </div>
  );
}

function FinishOverlay({ finish, mask }: { finish: Finish; mask?: string }) {
  const light =
    "radial-gradient(circle at var(--lx,50%) var(--ly,40%), rgb(255 255 255 / 0.55), transparent 45%)";
  const styles: Record<Finish, React.CSSProperties> = {
    glossy: { background: light, mixBlendMode: "soft-light" },
    matte: {
      background:
        "radial-gradient(circle at var(--lx,50%) var(--ly,40%), rgb(255 255 255 / 0.15), transparent 60%)",
      mixBlendMode: "soft-light",
    },
    holo: {
      background: `${light}, conic-gradient(from calc(var(--ry,0deg) * 8) at var(--lx,50%) var(--ly,50%), #ff5fa2, #ffd23f, #3ddc84, #2f5bff, #b26bff, #ff5fa2)`,
      mixBlendMode: "color-dodge",
      opacity: 0.55,
    },
    glitter: {
      background: `${light}, radial-gradient(circle, rgb(255 255 255 / 0.9) 0.6px, transparent 1.2px) 0 0 / 7px 7px`,
      mixBlendMode: "overlay",
    },
    chrome: {
      background: `linear-gradient(calc(110deg + var(--ry,0deg) * 3), transparent 20%, rgb(255 255 255 / 0.7) 45%, transparent 55%, rgb(255 255 255 / 0.4) 70%, transparent 85%)`,
      mixBlendMode: "overlay",
    },
    paper: {
      background:
        "repeating-radial-gradient(circle at 30% 30%, rgb(120 90 40 / 0.08) 0 1px, transparent 1px 3px)",
      mixBlendMode: "multiply",
    },
    crumpled: {
      background: `${light}, repeating-linear-gradient(37deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 28px), repeating-linear-gradient(-58deg, rgb(255 255 255 / 0.12) 0 2px, transparent 2px 34px)`,
      mixBlendMode: "overlay",
    },
    stamp: {
      background:
        "radial-gradient(circle, rgb(120 90 40 / 0.12) 0.6px, transparent 1px) 0 0 / 4px 4px",
      mixBlendMode: "multiply",
    },
    fabric: {
      background:
        "repeating-linear-gradient(45deg, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 3px), repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.12) 0 1px, transparent 1px 3px)",
      mixBlendMode: "overlay",
    },
  };
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 transition-opacity duration-[var(--duration-base)]"
      style={{
        ...styles[finish],
        maskImage: mask,
        WebkitMaskImage: mask,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
      }}
    />
  );
}
