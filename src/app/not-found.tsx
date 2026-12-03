import Link from "next/link";
import { Header, Footer } from "@/components/brand";
export default function NotFound() {
  return (
    <>
      <Header simple />
      <main id="main" className="empty-matches shell">
        <h1>
          Lost the <em>frequency?</em>
        </h1>
        <p>This page isn’t on the map. Let’s get you back to the music.</p>
        <Link href="/" className="button button-dark">
          Back to the beginning
        </Link>
      </main>
      <Footer />
    </>
  );
}
