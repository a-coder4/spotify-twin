import { Header, Footer } from "@/components/brand";
import Link from "next/link";
export const metadata = { title: "Privacy & your data" };
export default function Privacy() {
  return (
    <>
      <Header simple />
      <main id="main" className="prose-page shell">
        <Link href="/" className="back-link">
          Back to the music
        </Link>
        <h1>
          Your taste.
          <br />
          <em>Your choice.</em>
        </h1>
        <p className="prose-intro">
          Here’s what happens to the information you share with Spotify Twin.
        </p>
        <h2>What we collect</h2>
        <p>
          Your account email and password hash, profile details, listening
          information, Audio Twin clues, and the Wrapped images you upload. Your
          password is hashed; it is never stored as readable text. A session
          cookie keeps you signed in.
        </p>
        <h2>What other people see</h2>
        <p>
          You decide whether to make your profile discoverable. Discoverable
          profiles share your name, general location, music, and the basic clues
          needed for matching. Email and original screenshots are private.
          Spotify and Instagram links appear only when you turn on contact
          sharing. Use a display name and only share details you are comfortable
          making visible to other participants.
        </p>
        <h2>How screenshots are used</h2>
        <p>
          Your browser can read image text using locally served OCR software.
          You review the extracted text before applying details. Saved images
          are stored on our server, accessible only to your signed-in account.
          Image metadata is stripped from saved files.
        </p>
        <h2>How matches work</h2>
        <p>
          We compare artists, songs and genres, plus the Audio Twin clues you
          enter. Results explain shared details. These are estimates based on
          self-reported information, not confirmation of an official Spotify
          match. We do not access your Spotify listening history.
        </p>
        <h2>Your controls</h2>
        <p>
          In your profile, you can correct information, remove an upload, hide
          your profile, download your data, or permanently delete your account
          and its saved images. Information remains stored until you remove it.
          Deleted information may remain in operator backups until those backups
          expire.
        </p>
        <h2>A community for adults</h2>
        <p>
          You must be at least 18 to join the matching pool. This is an
          independent project and is not affiliated with or endorsed by Spotify.
          We don’t use advertising cookies or analytics trackers.
        </p>
        <Link className="button button-dark" href="/profile">
          Manage my data
        </Link>
      </main>
      <Footer />
    </>
  );
}
