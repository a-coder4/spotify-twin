import Link from "next/link";
import type { CSSProperties } from "react";

/** Staggers the shared bobbing animation so neighbours never move in step. */
export function drift(delay: number, seconds = 8): CSSProperties {
  return {
    "--drift-delay": `${delay}s`,
    "--drift-time": `${seconds}s`,
  } as CSSProperties;
}
export function TwinMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="37"
      height="28"
      viewBox="0 0 64 44"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 22C5 1 22 1 32 22s27 21 27 0S42 1 32 22 5 43 5 22Z"
        stroke="currentColor"
        strokeWidth="6"
      />
    </svg>
  );
}
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="spotifindmytwin home">
      <TwinMark />
      <span>
        spoti<span className="brand-soft">findmy</span>twin
      </span>
    </Link>
  );
}
export function Header() {
  return (
    <header className="site-header shell">
      <div className="header-pill drift" style={drift(-2, 9)}>
        <Brand />
        <span className="tag">Wrapped 2026</span>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer shell">
      <Brand />
      <p>Independent fan project. Not affiliated with Spotify.</p>
      <Link href="/privacy">Privacy &amp; your data</Link>
    </footer>
  );
}
