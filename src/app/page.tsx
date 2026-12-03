import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ImagePlus,
  LockKeyhole,
  ScanLine,
  Users,
} from "lucide-react";
import { Header, Footer, TwinMark } from "@/components/brand";
import TwinAtlas from "@/components/twin-atlas";
export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <section className="hero shell">
          <div className="hero-copy">
            <h1>
              Your music
              <br />
              has a <em>soulmate.</em>
            </h1>
            <p className="hero-description">
              Someone out there had your year on repeat.
              <br className="desktop-break" /> Bring your Wrapped. Let’s find
              each other.
            </p>
            <Link className="button button-dark hero-cta" href="/join">
              Find my Spotify twin <ArrowUpRight size={20} />
            </Link>
            <p className="hero-note">
              <LockKeyhole size={13} /> Your screenshots stay private. Your
              taste makes the connection.
            </p>
            <div className="hero-foot">
              <span>
                DIFFERENT PLACES.
                <br />
                SAME VERY SPECIFIC TASTE.
              </span>
              <a href="#how-it-works" aria-label="See how it works">
                <ArrowDown size={22} />
              </a>
            </div>
          </div>
          <TwinAtlas />
        </section>
        <div className="frequency-band" aria-hidden="true">
          <div>
            <span>Different cities.</span>
            <TwinMark />
            <em>Same obsession.</em>
            <TwinMark />
            <span>Different cities.</span>
            <TwinMark />
            <em>Same obsession.</em>
            <TwinMark />
          </div>
        </div>
        <section className="how-section shell" id="how-it-works">
          <div className="section-heading">
            <h2>
              You bring the Wrapped.
              <br />
              We connect <em>the dots.</em>
            </h2>
            <p>
              From an anonymous clue to a possible connection. A little music, a
              little detective work.
            </p>
          </div>
          <div className="steps">
            <article>
              <span className="step-number">01 / UPLOAD</span>
              <div className="step-visual upload-visual">
                <ImagePlus size={36} strokeWidth={1.2} />
                <span>
                  Your year.
                  <br />
                  In a few screenshots.
                </span>
                <span className="mini-file">
                  wrapped-2026.png <Check size={14} />
                </span>
              </div>
              <h3>Drop your Wrapped.</h3>
              <p>
                Upload your Audio Twin card and top music screenshots. We’ll
                read the text so you don’t have to type everything.
              </p>
            </article>
            <article>
              <span className="step-number">02 / CONNECT THE CLUES</span>
              <div className="step-visual clues-visual">
                <div>
                  <MapDot />
                  <span>THE CITY</span>
                  <strong>Somewhere new.</strong>
                </div>
                <div>
                  <Music2Small />
                  <span>THE SOUNDTRACK</span>
                  <strong>Strangely familiar.</strong>
                </div>
              </div>
              <h3>Add your side of the story.</h3>
              <p>
                Review your music, add a few details about yourself, and tell us
                what Wrapped revealed about your twin.
              </p>
            </article>
            <article>
              <span className="step-number">03 / FIND YOUR PEOPLE</span>
              <div className="step-visual match-visual">
                <span className="match-glyph">
                  <TwinMark />
                </span>
                <div>
                  <span>THE SAME DEEP CUTS.</span>
                  <span>THE SAME REPEAT BUTTON.</span>
                  <span>A WHOLE NEW PERSON.</span>
                </div>
              </div>
              <h3>See who sounds like you.</h3>
              <p>
                Explore real profiles with shared artists and matching clues.
                Every result shows why you might connect.
              </p>
            </article>
          </div>
        </section>
        <section className="manifesto">
          <div className="shell manifesto-inner">
            <div>
              <h2>
                Not just your top five.
                <br />
                <em>Your kind of person.</em>
              </h2>
              <p>
                The niche artist. The comfort album. That one song you played an
                unreasonable number of times. There’s someone who gets it.
              </p>
              <Link href="/join" className="button button-lime">
                Put yourself on the map <ArrowUpRight size={20} />
              </Link>
            </div>
            <div className="manifesto-note">
              <TwinMark />
              <p>
                Music taste is personal.
                <br />
                Finding your people
                <br />
                should feel that way, too.
              </p>
              <span>BUILT FOR THE LISTENERS · 2026</span>
            </div>
          </div>
        </section>
        <section className="faq-section shell">
          <h2>
            A few things
            <br />
            <em>worth knowing.</em>
          </h2>
          <div className="faq-list">
            <details>
              <summary>Is this made by Spotify?</summary>
              <p>
                No. Spotify Twin is an independent community project inspired by
                Wrapped 2026. We don’t access your Spotify account or ask for
                your Spotify password.
              </p>
            </details>
            <details>
              <summary>Will you find my actual Audio Twin?</summary>
              <p>
                We compare the clues you share with people who join here.
                Spotify doesn’t provide an identity lookup, so results are
                possible matches, never a verified official twin. More people
                joining gives your twin more chances to find you.
              </p>
            </details>
            <details>
              <summary>Who can see my screenshots?</summary>
              <p>
                Only you. Original screenshots are private. Other participants
                see the profile details you choose to make discoverable. Contact
                links are shared only if you opt in.
              </p>
            </details>
            <details>
              <summary>What if my twin hasn’t joined yet?</summary>
              <p>
                Your profile stays ready. Come back and refresh your matches as
                people join, or explore listeners with similar taste. We won’t
                fill your results with made-up profiles.
              </p>
            </details>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
function MapDot() {
  return <ScanLine size={20} strokeWidth={1.4} />;
}
function Music2Small() {
  return <Users size={20} strokeWidth={1.4} />;
}
