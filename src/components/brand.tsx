import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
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
        strokeWidth="5"
      />
    </svg>
  );
}
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Spotify Twin home">
      <TwinMark />
      <span>
        spotify<span className="brand-light">twin</span>
        <span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
export function Header({ simple = false }: { simple?: boolean }) {
  return (
    <header className="site-header shell">
      <Brand />
      <nav aria-label="Main navigation">
        {!simple && (
          <>
            <a className="nav-how" href="/#how-it-works">
              How it works
            </a>
            <Link className="nav-how" href="/matches">
              Find your people
            </Link>
          </>
        )}
        <Link className="nav-login" href="/login">
          Log in <ArrowUpRight size={16} />
        </Link>
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer shell">
      <Brand />
      <p>Made for the people behind the playlists.</p>
      <div>
        <Link href="/privacy">Privacy & your data</Link>
        <span>Independent. Not affiliated with Spotify.</span>
      </div>
    </footer>
  );
}
