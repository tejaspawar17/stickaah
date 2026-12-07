import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { StyleGuideDemos } from "./demos";

export const metadata: Metadata = { title: "Style guide · Stickaah" };

const SURFACES = [
  ["background", "--background"],
  ["surface", "--surface"],
  ["surface-raised", "--surface-raised"],
  ["surface-sunken", "--surface-sunken"],
  ["border", "--border"],
  ["border-strong", "--border-strong"],
];
const TEXT = [
  ["foreground", "--foreground"],
  ["muted", "--muted"],
  ["subtle", "--subtle"],
  ["accent", "--accent"],
];
const STICKER = [
  ["lemon", "--sticker-lemon"],
  ["pink", "--sticker-pink"],
  ["cobalt", "--sticker-cobalt"],
  ["tomato", "--sticker-tomato"],
  ["teal", "--sticker-teal"],
  ["lime", "--sticker-lime"],
  ["paper", "--sticker-paper"],
];

function Swatches({ title, items }: { title: string; items: string[][] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {items.map(([name, token]) => (
          <div key={token} className="flex flex-col gap-2">
            <div
              className="aspect-[4/3] rounded-[var(--radius-md)] border border-border"
              style={{ background: `var(${token})` }}
            />
            <div className="text-sm font-medium">{name}</div>
            <code className="font-mono text-xs text-subtle">{token}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StyleGuide() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 py-10 sm:px-8">
      <header className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href="/">
            <ArrowLeft /> Back to the editor
          </Link>
        </Button>
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-extrabold tracking-tight sm:text-6xl">
          Stickaah style guide
        </h1>
        <p className="max-w-2xl text-muted">
          A quiet, near-black workspace so the stickers are the loudest thing on screen.
          Colours come from the mood board: saturated print inks, white die-cut borders
          and one acid-lime accent. Every token lives in <code className="font-mono text-foreground">src/app/globals.css</code>.
        </p>
      </header>

      <section className="flex flex-col gap-8">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Colour</h2>
        <Swatches title="Surfaces" items={SURFACES} />
        <Swatches title="Text and accent" items={TEXT} />
        <Swatches title="Sticker inks" items={STICKER} />
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Type</h2>
        <Panel className="flex flex-col gap-5 p-6">
          <div>
            <div className="font-[family-name:var(--font-display)] text-5xl font-extrabold tracking-tight">Peel. Stick. Bomb.</div>
            <code className="font-mono text-xs text-subtle">Display · Bricolage Grotesque 800 · headings and the logo</code>
          </div>
          <div>
            <div className="text-base">Turn any image into a die-cut sticker with a finish that catches the light.</div>
            <code className="font-mono text-xs text-subtle">Body · Geist 400 · 16 px</code>
          </div>
          <div>
            <div className="font-mono text-sm tracking-widest">300 DPI · 6 MM BORDER · GLB</div>
            <code className="font-mono text-xs text-subtle">Mono · Geist Mono · specs and values</code>
          </div>
        </Panel>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Shape and motion</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel className="flex items-end gap-4 p-6">
            {[
              ["sm", "8px"],
              ["md", "12px"],
              ["lg", "20px"],
            ].map(([n, v]) => (
              <div key={n} className="flex flex-col items-center gap-2">
                <div className="size-16 border-2 border-accent" style={{ borderRadius: v }} />
                <code className="font-mono text-xs text-subtle">radius-{n} · {v}</code>
              </div>
            ))}
          </Panel>
          <Panel className="flex flex-col gap-2 p-6 font-mono text-xs text-muted">
            <div>fast · 120 ms · presses and hovers</div>
            <div>base · 220 ms · panels and tilt easing</div>
            <div>slow · 420 ms · peel and page moves</div>
            <div>spring · cubic-bezier(0.34, 1.56, 0.64, 1)</div>
          </Panel>
        </div>
      </section>

      <StyleGuideDemos />
    </div>
  );
}
