import { ArrowDown } from "lucide-react";
import { Header, Footer, drift } from "@/components/brand";
import TwinFinder from "@/components/twin-finder";

export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <section className="hero shell">
          <span className="tag drift" style={drift(-5, 7)}>
            Audio Twin · 2026
          </span>
          <h1 className="hero-title drift" style={drift(0, 10)}>
            <span>Find</span> <span>my</span> <span>twin</span>
          </h1>
          <div className="hero-card drift" style={drift(-3, 8)}>
            <p>
              Spotify told you about your Audio Twin. It didn’t tell you who
              they are. Drop in the screens Wrapped gave you about them, tell us
              a little about you, and we’ll look for the listener on the other
              end.
            </p>
            <a className="button button-primary" href="#start">
              Start with my Wrapped <ArrowDown size={19} />
            </a>
            <small>
              No account. No Spotify login. It all happens on this page.
            </small>
          </div>
        </section>
        <TwinFinder />
      </main>
      <Footer />
    </>
  );
}
