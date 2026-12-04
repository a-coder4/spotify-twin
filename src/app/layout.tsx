import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import HeatField from "@/components/heat-field";
import "./globals.css";

const sans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});
// Archivo carries a width axis; the headings use its widest, heaviest cut.
const display = localFont({
  src: "./fonts/archivo-latin.woff2",
  variable: "--font-display",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});
export const metadata: Metadata = {
  title: {
    default: "spotifindmytwin — find your Wrapped Audio Twin",
    template: "%s · spotifindmytwin",
  },
  description:
    "Spotify told you about your Audio Twin, not who they are. Drop in your 2026 Wrapped, add the clues, and find the listener on the other end.",
  applicationName: "spotifindmytwin",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "spotifindmytwin",
    description:
      "Find the person behind your Wrapped 2026 Audio Twin card. An independent fan project.",
    type: "website",
  },
};
export const viewport: Viewport = {
  themeColor: "#0e0c12",
  colorScheme: "dark",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className={`${sans.variable} ${display.variable}`}>
        <HeatField />
        <div className="grain" aria-hidden="true" />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="page">{children}</div>
        <Analytics />
      </body>
    </html>
  );
}
