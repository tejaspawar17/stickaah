"use client";

import * as React from "react";
import { Swatch } from "@/components/ui/panel";
import { RadioCard, RadioCards } from "@/components/ui/radio-cards";
import { FINISHES, useEditor, type Finish } from "@/lib/editor-store";
import { cn } from "@/lib/utils";
import { FINISH_LABEL, FINISH_SWATCH } from "@/components/editor/editor-meta";

/** Moment 2: the finish strip, the main playground. Swipes sideways on phones. */
export function FinishStrip() {
  const { finish, setFinish } = useEditor();
  const ref = React.useRef<HTMLDivElement>(null);
  // Fade the right edge only while there are more finishes to swipe to
  const [more, setMore] = React.useState(false);
  const check = React.useCallback(() => {
    const el = ref.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);
  React.useEffect(() => {
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [check]);
  // Keep the chosen finish in view when it changes (keyboard shortcuts, phones)
  React.useEffect(() => {
    ref.current?.querySelector('[data-state="checked"]')?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [finish]);
  return (
    <div className="pointer-events-none flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:p-5">
      <div className="glass-thick pointer-events-auto max-w-full overflow-hidden rounded-[var(--radius-strip)]">
        <div ref={ref} onScroll={check} className={cn("overflow-x-auto p-1.5 [scrollbar-width:none]", more && "[mask-image:linear-gradient(to_right,black_calc(100%-40px),transparent)]")}>
          <RadioCards aria-label="Finish" value={finish} onValueChange={(v) => setFinish(v as Finish)}>
            {FINISHES.map((f, i) => (
              <RadioCard key={f} value={f} title={`${FINISH_LABEL[f]} (${i + 1})`}>
                <Swatch background={FINISH_SWATCH[f]} />
                {FINISH_LABEL[f]}
              </RadioCard>
            ))}
          </RadioCards>
        </div>
      </div>
    </div>
  );
}
