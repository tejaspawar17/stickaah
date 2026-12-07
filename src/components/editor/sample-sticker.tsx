/**
 * An original sample sticker used before the user uploads anything.
 * The white outline is the die-cut border; its width follows the Cut step.
 */
const blob =
  "M60 150 C40 80 120 30 200 45 C250 20 330 40 350 100 C390 130 385 210 340 240 C320 300 230 320 170 300 C100 320 30 280 40 220 C20 200 30 170 60 150 Z";

/** The die-cut silhouette as a CSS mask, so finish effects stay inside the cut. */
export function stickerMask(borderPx: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 340"><path d="${blob}" fill="black" stroke="black" stroke-width="${borderPx * 2}" stroke-linejoin="round"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function SampleSticker({ borderPx = 14 }: { borderPx?: number }) {
  return (
    <svg
      viewBox="0 0 400 340"
      className="h-full w-full"
      role="img"
      aria-label="Sample sticker that says Stickaah"
    >
      <defs>
        <filter id="sticker-drop" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodOpacity="0.45" />
        </filter>
      </defs>
      <g filter="url(#sticker-drop)">
        <path
          d={blob}
          fill="var(--sticker-paper)"
          stroke="var(--sticker-paper)"
          strokeWidth={borderPx * 2}
          strokeLinejoin="round"
        />
        <path d={blob} fill="var(--sticker-pink)" />
        <path
          d="M300 70 l14 30 32 4 -24 22 7 32 -29 -16 -29 16 7 -32 -24 -22 32 -4 z"
          fill="var(--sticker-lemon)"
          stroke="var(--sticker-paper)"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <text
          x="195"
          y="190"
          textAnchor="middle"
          fontFamily="var(--font-display), system-ui"
          fontWeight="800"
          fontSize="54"
          fill="var(--sticker-paper)"
          stroke="var(--sticker-cobalt)"
          strokeWidth="10"
          paintOrder="stroke"
          letterSpacing="-1"
        >
          STICKAAH
        </text>
        <text
          x="195"
          y="236"
          textAnchor="middle"
          fontFamily="var(--font-geist-mono), monospace"
          fontWeight="600"
          fontSize="16"
          fill="var(--sticker-paper)"
          letterSpacing="4"
        >
          PEEL · STICK · BOMB
        </text>
      </g>
    </svg>
  );
}
