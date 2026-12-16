import type { Metadata, Viewport } from "next";
import {
  Archivo_Black,
  Bagel_Fat_One,
  Big_Shoulders,
  Bricolage_Grotesque,
  Climate_Crisis,
  DM_Sans,
  DM_Serif_Display,
  Familjen_Grotesk,
  Figtree,
  Fraunces,
  Geist,
  Geist_Mono,
  Gloock,
  Instrument_Serif,
  Inter,
  Inter_Tight,
  Manrope,
  Onest,
  Plus_Jakarta_Sans,
  Space_Grotesk,
  Syne,
  Unbounded,
  Young_Serif,
} from "next/font/google";
import "./globals.css";
import { IconProvider } from "@/components/design/icon-provider";
import { TokenSync } from "@/components/design/token-sync";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Fonts for the tweak panel pickers. Not preloaded, so each one only
// downloads when it is picked.
const bricolageGrotesqueAlt = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const instrumentSerifAlt = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"], preload: false });
const frauncesAlt = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], preload: false });
const dmSerifDisplayAlt = DM_Serif_Display({ variable: "--font-dm-serif", subsets: ["latin"], weight: "400", preload: false });
const gloockAlt = Gloock({ variable: "--font-gloock", subsets: ["latin"], weight: "400", preload: false });
const youngSerifAlt = Young_Serif({ variable: "--font-young-serif", subsets: ["latin"], weight: "400", preload: false });
const unboundedAlt = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], preload: false });
const syneAlt = Syne({ variable: "--font-syne", subsets: ["latin"], preload: false });
const spaceGroteskAlt = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], preload: false });
const archivoBlackAlt = Archivo_Black({ variable: "--font-archivo-black", subsets: ["latin"], weight: "400", preload: false });
const bagelFatOneAlt = Bagel_Fat_One({ variable: "--font-bagel", subsets: ["latin"], weight: "400", preload: false });
const climateCrisisAlt = Climate_Crisis({ variable: "--font-climate", subsets: ["latin"], preload: false });
const bigShouldersAlt = Big_Shoulders({ variable: "--font-big-shoulders", subsets: ["latin"], preload: false, adjustFontFallback: false });
const familjenGroteskAlt = Familjen_Grotesk({ variable: "--font-familjen", subsets: ["latin"], preload: false });
const interAlt = Inter({ variable: "--font-inter", subsets: ["latin"] });
const interTightAlt = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"], preload: false });
const dmSansAlt = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], preload: false });
const manropeAlt = Manrope({ variable: "--font-manrope", subsets: ["latin"], preload: false });
const plusJakartaSansAlt = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], preload: false });
const figtreeAlt = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false });
const onestAlt = Onest({ variable: "--font-onest", subsets: ["latin"], preload: false });
const altFonts = [interAlt, bricolageGrotesqueAlt, instrumentSerifAlt, frauncesAlt, dmSerifDisplayAlt, gloockAlt, youngSerifAlt, unboundedAlt, syneAlt, spaceGroteskAlt, archivoBlackAlt, bagelFatOneAlt, climateCrisisAlt, bigShouldersAlt, familjenGroteskAlt, interTightAlt, dmSansAlt, manropeAlt, plusJakartaSansAlt, figtreeAlt, onestAlt]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "Stickaah: turn any image into a sticker",
  description:
    "Turn 2D art and photos into die-cut stickers with holo, glitter and fabric finishes, tilt them in the light, and sticker-bomb 3D objects.",
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${altFonts} h-full antialiased`}
    >
      <body className="min-h-full">
        <TokenSync />
        <IconProvider>{children}</IconProvider>
      </body>
    </html>
  );
}
