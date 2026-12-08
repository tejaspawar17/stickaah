import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  DM_Sans,
  DM_Serif_Display,
  Fraunces,
  Geist,
  Geist_Mono,
  Instrument_Serif,
  Inter_Tight,
  Manrope,
  Unbounded,
} from "next/font/google";
import "./globals.css";
import { TokenSync } from "@/components/design/token-sync";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

// Alternative pairs for the tweak panel's type picker. Not preloaded, so
// they only download when a pair that uses them is chosen.
// Second handle on Bricolage, so the type picker can preview it even while
// another pair has taken over --font-display.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["600", "700", "800"], preload: false });
const interTight = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"], preload: false });
const instrumentSerif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"], preload: false });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], preload: false });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], preload: false });
const dmSerif = DM_Serif_Display({ variable: "--font-dm-serif", subsets: ["latin"], weight: "400", preload: false });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], preload: false });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], preload: false });
const altFonts = [bricolage, interTight, instrumentSerif, fraunces, dmSans, dmSerif, manrope, unbounded]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "Stickaah: turn any image into a sticker",
  description:
    "Turn 2D art and photos into die-cut stickers with holo, glitter and fabric finishes, tilt them in the light, and sticker-bomb 3D objects.",
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${altFonts} h-full antialiased`}
    >
      <body className="min-h-full">
        <TokenSync />
        {children}
      </body>
    </html>
  );
}
