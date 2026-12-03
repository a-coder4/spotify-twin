import Link from "next/link";
import { Header, Footer, drift } from "@/components/brand";
export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="shell lone">
        <div className="card drift" style={drift(-1)}>
          <span className="tag">404</span>
          <h1 className="mega">Lost the signal</h1>
          <p className="lede">
            This page isn’t part of the search. Your twin is back on the main
            page.
          </p>
          <Link href="/" className="button button-primary">
            Back to the search
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
