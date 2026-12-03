"use client";
import Link from "next/link";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="shell lone">
      <div className="card">
        <span className="tag">Interference</span>
        <h1 className="mega">That didn’t load</h1>
        <p className="lede">
          Something interrupted this page. Anything you already saved is still
          there.
        </p>
        <div className="contact">
          <button onClick={reset} className="button button-primary">
            Try again
          </button>
          <Link href="/" className="button button-ghost">
            Back to the search
          </Link>
        </div>
      </div>
    </main>
  );
}
