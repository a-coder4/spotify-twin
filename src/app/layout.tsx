import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const sans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});
const mono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-mono",
  weight: "100 900",
  display: "swap",
});
const editorial = localFont({
  src: [
    {
      path: "./fonts/cormorant-garamond-latin.woff2",
      weight: "400 500",
      style: "normal",
    },
    {
      path: "./fonts/cormorant-garamond-italic-latin.woff2",
      weight: "400 500",
      style: "italic",
    },
  ],
  variable: "--font-editorial",
  display: "swap",
});
export const metadata: Metadata = {
  title: {
    default: "Spotify Twin — Somewhere, someone listens like you.",
    template: "%s · Spotify Twin",
  },
  description:
    "Bring your 2026 Wrapped. Follow your Audio Twin clues. Find people who share your very specific taste in music.",
  applicationName: "Spotify Twin",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "Your music has a soulmate.",
    description:
      "Find your people through Spotify Wrapped 2026. An independent community project.",
    type: "website",
  },
};
export const viewport: Viewport = {
  themeColor: "#f3f1e8",
  colorScheme: "light",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body
        className={`${sans.variable} ${mono.variable} ${editorial.variable}`}
      >
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
