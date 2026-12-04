import Link from "next/link";
import { Header, Footer } from "@/components/brand";
export const metadata = { title: "Privacy & your data" };
export default function Privacy() {
  return (
    <>
      <Header />
      <main id="main" className="shell lone">
        <article className="card prose">
          <Link href="/" className="text-button">
            ← Back to the search
          </Link>
          <span className="tag">Privacy</span>
          <h1 className="mega">Your taste, your call</h1>
          <p className="lede">
            There are no accounts here. This is what happens to what you type
            in.
          </p>
          <h2>What we keep</h2>
          <p>
            The answers you submit: your age and star sign, and whichever of
            your display name, city, country, listening time, Spotify join date,
            Spotify profile link and email address you choose to give, along
            with what Wrapped told you about your twin: where they are, their
            age, star sign, listening time and join date, the song from their
            library, and your “How we’re connected” text. A random cookie ties
            this browser to those answers so you can come back, edit them, or
            delete them. Nothing is saved until you press “Find my twin”. It is
            kept in a Google Cloud Firestore database that only this site’s
            server can read.
          </p>
          <h2>Your screenshots never leave your device</h2>
          <p>
            Screenshots are read by text-recognition software that runs inside
            your browser. The images are not uploaded, and they are gone when
            you close the page. Only the text you leave in the form is sent.
          </p>
          <h2>Who sees what</h2>
          <p>
            Listeners you match with can see your display name, city and
            country, if you gave them. A possible twin also sees your Spotify
            profile link, the song Wrapped gave you from your twin’s library,
            and your “How we’re connected” text, so they can tell whether it is
            really them. Your age, star sign and the other details are used for
            matching and are not displayed, though a match is told which of
            their clues you fit.
          </p>
          <h2>Your email</h2>
          <p>
            Leaving an email address is optional. It stays private unless you
            and a possible twin both explicitly agree to share addresses. We use
            it for a match alert, connection updates, verification and requested
            deletion links. Match alerts link directly to the possible twin’s
            Spotify profile. Verification and connection links can open your
            answers. Deletion links can only remove your profile after
            confirmation. Keep these private links to yourself. You can remove
            your address at any time.
          </p>
          <h2>Connecting with a match</h2>
          <p>
            Both people must verify their saved email by opening an emailed
            link, then separately agree to share it with each other. We keep
            these choices and pending email delivery attempts with your answers.
            You can decline, withdraw, or revoke a connection. Revoking stops
            future access on this site; it cannot erase an address someone
            already saw. Changing or removing your email revokes your sharing
            choices.
          </p>
          <h2>Deleting from another device</h2>
          <p>
            Under “Been here before?”, enter the address you left and we email a
            deletion link that works for one hour. It opens a small confirmation
            screen. Nothing is deleted until you choose “Yes, delete me”. You do
            not need to sign in or load the main form. Typing an address shows
            nothing about whether it is in the search.
          </p>
          <h2>How matches work</h2>
          <p>
            We compare what Wrapped told you about your twin with other
            listeners’ details, and theirs with yours, and check whether your
            connection cards have similar wording. That wording is supporting
            context, not proof. Possible twins need different known countries
            and at least three distinct matching clues. Results are estimates
            from what people entered. They are not confirmed by Spotify, and we
            never access your Spotify account.
          </p>
          <h2>Removing your data</h2>
          <p>
            “Remove me from the search” deletes your answers and your email
            address straight away, and every browser and emailed link that
            opened them stops working. If you no longer have the browser you
            used, a deletion email lets you confirm removal directly. Without
            either, the site has no way to tell which answers are yours, so
            leave an email if you might want to come back from somewhere else.
          </p>
          <h2>For adults</h2>
          <p>
            You must be 18 or older to join the search. This is an independent
            fan project, not affiliated with or endorsed by Spotify. There are
            no advertising cookies. Page views are counted with Vercel Web
            Analytics, which sets no cookies and does not identify you.
          </p>
          <Link className="button button-primary" href="/">
            Find my twin
          </Link>
        </article>
      </main>
      <Footer />
    </>
  );
}
