"use client";
import Link from "next/link";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="empty-matches shell">
      <h1>
        A little <em>interference.</em>
      </h1>
      <p>Something interrupted this page. Your saved profile is still there.</p>
      <div className="empty-actions">
        <button onClick={reset} className="button button-dark">
          Try again
        </button>
        <Link href="/" className="button button-outline">
          Go home
        </Link>
      </div>
    </main>
  );
}
