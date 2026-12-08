"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, CopyIcon, ArrowCounterClockwiseIcon, SlidersHorizontalIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  KNOBS,
  SPRING_USE,
  DISPLAY_FONTS,
  UI_FONTS,
  exportTokens,
  knobCss,
  useDesignTokens,
  useSpring,
  type SpringName,
} from "@/lib/design-tokens";

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between text-footnote">
        <span className="text-muted">{label}</span>
        <span className="font-mono text-caption text-foreground">{value}</span>
      </div>
      {children}
    </div>
  );
}

function SpringPreview({ name }: { name: SpringName }) {
  const transition = useSpring(name);
  const [on, setOn] = React.useState(false);
  const ref = React.useRef<HTMLButtonElement>(null);
  const [travel, setTravel] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTravel(el.clientWidth - 32));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => setOn((v) => !v)}
      className="relative h-8 w-full rounded-full bg-surface-sunken outline-none focus-visible:ring-2 focus-visible:ring-accent"
      aria-label={`Play the ${name} spring`}
    >
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-caption text-subtle">
        Tap to play
      </span>
      <motion.span
        className="absolute top-1 left-1 block size-6 rounded-full bg-accent"
        animate={{ x: on ? travel : 0 }}
        transition={transition}
      />
    </button>
  );
}

function FontList({
  title,
  hint,
  fonts,
  value,
  onChange,
  sample,
}: {
  title: string;
  hint: string;
  fonts: { id: string; name: string; note: string; cssVar: string }[];
  value: string;
  onChange: (id: string) => void;
  sample: (f: { id: string; name: string; note: string; cssVar: string }) => React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" role="radiogroup" aria-label={title}>
      <div className="flex items-baseline justify-between">
        <h3 className="text-caption font-semibold tracking-wide text-subtle uppercase">{title}</h3>
        <span className="text-caption text-subtle">{hint}</span>
      </div>
      {fonts.map((f) => (
        <button
          key={f.id}
          type="button"
          role="radio"
          aria-checked={value === f.id}
          onClick={() => onChange(f.id)}
          className="flex flex-col gap-0.5 rounded-[var(--radius-md)] border border-hairline px-3 py-2 text-left transition-[border-color,transform] duration-150 outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.98] aria-checked:!border-accent aria-checked:bg-white/[0.04]"
        >
          {sample(f)}
          <span className="text-footnote">{f.name}</span>
          <span className="text-caption text-subtle">{f.note}</span>
        </button>
      ))}
    </section>
  );
}

export function TweakPanel() {
  const [open, setOpen] = React.useState(false);
  // Open by default on wide screens only, so it never covers a phone screen.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the screen width after mount
    if (window.matchMedia("(min-width: 1024px)").matches) setOpen(true);
  }, []);
  const [copied, setCopied] = React.useState(false);
  const { knobs, springs, displayFont, uiFont, headingWeight, setHeadingWeight, setDisplayFont, setUiFont, setKnob, setSpring, reset } = useDesignTokens();
  const smooth = useSpring("smooth");

  const copy = async () => {
    await navigator.clipboard.writeText(exportTokens({ knobs, springs, displayFont, uiFont, headingWeight }));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const groups = ["Glass", "Shape"] as const;

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.aside
            key="panel"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={smooth}
            style={{ transformOrigin: "bottom right" }}
            className="glass flex max-h-[70vh] w-[min(320px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[var(--window-radius)]"
            aria-label="Tweak panel"
          >
            <header className="flex items-center justify-between border-b border-hairline px-4 py-3">
              <div>
                <div className="text-headline font-semibold">Tweak</div>
                <div className="text-caption text-subtle">Changes apply to the whole app</div>
              </div>
              <Button variant="ghost" size="icon" aria-label="Close tweak panel" onClick={() => setOpen(false)}>
                <XIcon />
              </Button>
            </header>

            <div className="flex flex-col gap-6 overflow-y-auto px-4 py-4">
              <section className="flex flex-col gap-3">
                <h3 className="text-caption font-semibold tracking-wide text-subtle uppercase">Heading weight</h3>
                <Row
                  label="Lighter ← → Bolder"
                  value={headingWeight == null ? `Font default (${(DISPLAY_FONTS.find((f) => f.id === displayFont) ?? DISPLAY_FONTS[0]).weight})` : String(headingWeight)}
                >
                  <Slider
                    aria-label="Heading weight"
                    min={300}
                    max={900}
                    step={100}
                    value={[headingWeight ?? (DISPLAY_FONTS.find((f) => f.id === displayFont) ?? DISPLAY_FONTS[0]).weight]}
                    onValueChange={([v]) => setHeadingWeight(v)}
                  />
                </Row>
                <p className="text-caption text-subtle">
                  Only fonts with several weights respond. Serifs like Instrument Serif come in one weight.
                  {headingWeight != null && (
                    <>
                      {" "}
                      <button type="button" className="text-foreground underline underline-offset-2" onClick={() => setHeadingWeight(null)}>
                        Use font default
                      </button>
                    </>
                  )}
                </p>
              </section>
              <FontList
                title="Display font"
                hint="Logo and headings"
                fonts={DISPLAY_FONTS}
                value={displayFont}
                onChange={setDisplayFont}
                sample={(f) => (
                  <span
                    className="text-title-3 leading-tight"
                    style={{ fontFamily: `var(${f.cssVar})`, fontWeight: (f as (typeof DISPLAY_FONTS)[number]).weight, letterSpacing: (f as (typeof DISPLAY_FONTS)[number]).tracking }}
                  >
                    Peel. Stick.
                  </span>
                )}
              />
              <FontList
                title="Interface font"
                hint="Buttons, labels, body"
                fonts={UI_FONTS}
                value={uiFont}
                onChange={setUiFont}
                sample={(f) => (
                  <span className="text-body" style={{ fontFamily: `var(${f.cssVar})` }}>
                    Add art · Pick a finish · 6 mm
                  </span>
                )}
              />

              {groups.map((g) => (
                <section key={g} className="flex flex-col gap-4">
                  <h3 className="text-caption font-semibold tracking-wide text-subtle uppercase">{g}</h3>
                  {KNOBS.filter((k) => k.group === g).map((k) => (
                    <Row key={k.id} label={k.label} value={knobCss(k.id, knobs[k.id])}>
                      <Slider
                        aria-label={k.label}
                        min={k.min}
                        max={k.max}
                        step={k.step}
                        value={[knobs[k.id]]}
                        onValueChange={([v]) => setKnob(k.id, v)}
                      />
                    </Row>
                  ))}
                </section>
              ))}

              <section className="flex flex-col gap-4">
                <h3 className="text-caption font-semibold tracking-wide text-subtle uppercase">Springs</h3>
                {(Object.keys(springs) as SpringName[]).map((n) => (
                  <div key={n} className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-hairline p-3">
                    <div>
                      <div className="text-footnote font-medium capitalize">{n}</div>
                      <div className="text-caption text-subtle">{SPRING_USE[n]}</div>
                    </div>
                    <SpringPreview name={n} />
                    <Row label="Stiffness" value={String(springs[n].stiffness)}>
                      <Slider
                        aria-label={`${n} stiffness`}
                        min={50}
                        max={1000}
                        step={10}
                        value={[springs[n].stiffness]}
                        onValueChange={([v]) => setSpring(n, { stiffness: v })}
                      />
                    </Row>
                    <Row label="Damping" value={String(springs[n].damping)}>
                      <Slider
                        aria-label={`${n} damping`}
                        min={5}
                        max={80}
                        step={1}
                        value={[springs[n].damping]}
                        onValueChange={([v]) => setSpring(n, { damping: v })}
                      />
                    </Row>
                  </div>
                ))}
              </section>
            </div>

            <footer className="flex gap-2 border-t border-hairline px-4 py-3">
              <Button variant="ghost" size="sm" onClick={reset}>
                <ArrowCounterClockwiseIcon /> Reset
              </Button>
              <Button variant="primary" size="sm" className="ml-auto" onClick={copy}>
                {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy values"}
              </Button>
            </footer>
          </motion.aside>
        )}
      </AnimatePresence>
      {!open && (
        <Button variant="secondary" className="glass" onClick={() => setOpen(true)}>
          <SlidersHorizontalIcon /> Tweak
        </Button>
      )}
    </div>
  );
}
