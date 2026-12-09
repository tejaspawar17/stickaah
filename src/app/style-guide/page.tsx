import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { StyleGuideDemos } from "./demos";
import { TweakPanel } from "@/components/design/tweak-panel";
import {
  ElevationDemo,
  GlassDemo,
  RadiusDemo,
  SpaceDemo,
  SpringDemo,
  TypeDemo,
} from "./token-demos";

export const metadata: Metadata = { title: "Style guide · Stickaah" };

const GREYS = ["10", "20", "30", "40", "50", "60", "70", "80", "90", "100"].map((n) => [`gray ${n}`, `--gray-${n}`]);
const ACCENTS = [
  ["lime (action)", "--accent-active"],
  ["orange", "--accent-orange"],
  ["yellow", "--accent-yellow"],
  ["magenta", "--accent-magenta"],
  ["purple", "--accent-purple"],
  ["blue (selection)", "--accent-blue"],
  ["cyan", "--accent-cyan"],
  ["teal", "--accent-teal"],
  ["green", "--accent-green"],
  ["red (errors)", "--danger"],
];
const SURFACES = [
  ["canvas", "--surface-canvas"],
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
    <>
    <div aria-hidden className="dot-grid fixed inset-0 -z-10" />
    <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 pt-10 pb-40 sm:px-8">
      <header className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href="/">
            <ArrowLeftIcon /> Back to the editor
          </Link>
        </Button>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG logo */}
        <img src="/brand/stickaah-logo.svg" alt="Stickaah logo" width={194} height={60} className="h-14 w-auto -rotate-3 self-start sm:h-16" />
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-extrabold tracking-tight sm:text-6xl">
          Stickaah style guide
        </h1>
        <p className="max-w-2xl text-muted">
          A quiet, near-black workspace so the stickers are the loudest thing on screen.
          Colours come from the mood board: saturated print inks, white die-cut borders
          an IBM Carbon grey scale, lime for actions and a family of supporting accents. Every token lives in <code className="font-mono text-foreground">src/app/globals.css</code>.
        </p>
      </header>

      <section className="flex flex-col gap-8">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Colour</h2>
        <Swatches title="Grey scale (IBM Carbon)" items={GREYS} />
        <Swatches title="Accents" items={ACCENTS} />
        <Swatches title="Surfaces" items={SURFACES} />
        <Swatches title="Text and accent" items={TEXT} />
        <Swatches title="Sticker inks" items={STICKER} />
      </section>

      <section className="flex flex-col gap-6">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Glass</h2>
          <p className="text-footnote text-muted">Three thicknesses. Blur, tint, edge line and highlight are all tweakable.</p>
        </div>
        <GlassDemo />
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Elevation</h2>
        <ElevationDemo />
      </section>

      <section className="flex flex-col gap-6">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Type</h2>
          <p className="text-footnote text-muted">Inter for the interface, Bricolage Grotesque at a light 500 for titles, Geist Mono for values.</p>
        </div>
        <Panel className="px-6 py-3">
          <TypeDemo />
        </Panel>
      </section>

      <section className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-4">
          <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Spacing</h2>
          <Panel className="p-6"><SpaceDemo /></Panel>
        </div>
        <div className="flex flex-col gap-4">
          <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Radius</h2>
          <Panel className="p-6"><RadiusDemo /></Panel>
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-title-2 font-bold">Motion</h2>
          <p className="text-footnote text-muted">Three springs and nothing else. Tune them in the tweak panel.</p>
        </div>
        <SpringDemo />
      </section>

      <StyleGuideDemos />
      <TweakPanel />
    </div>
    </>
  );
}
