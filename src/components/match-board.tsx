"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Headphones,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import AppHeader from "./app-header";
import { TwinMark } from "./brand";
import type { Profile, TwinMatch } from "@/lib/types";
type Mode = "all" | "clues" | "taste";
export default function MatchBoard() {
  const router = useRouter();
  const [matches, setMatches] = useState<TwinMatch[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    setError("");
    setRefreshing(true);
    try {
      const [mr, pr] = await Promise.all([
        fetch("/api/matches"),
        fetch("/api/profile"),
      ]);
      if (mr.status === 401 || pr.status === 401) {
        router.replace("/login");
        return;
      }
      const [m, p] = await Promise.all([mr.json(), pr.json()]);
      if (!mr.ok || !pr.ok)
        throw new Error(
          m.error ||
            p.error ||
            "Could not load your matches. Please try again.",
        );
      setMatches(m.matches);
      setTotal(m.totalProfiles);
      setProfile(p.profile);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not load your matches. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);
  useEffect(() => {
    void load();
  }, [load]);
  async function share() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/join`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(
        "Could not copy the link. Share this site’s address to invite a friend.",
      );
    }
  }
  const shown = matches
    .filter(
      (m) =>
        (mode === "all" ||
          (mode === "clues" ? m.clueScore > 0 : m.tasteScore > 0)) &&
        [
          m.profile.name,
          m.profile.city,
          m.profile.country,
          ...m.profile.topArtists,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      mode === "clues"
        ? b.clueScore - a.clueScore
        : mode === "taste"
          ? b.tasteScore - a.tasteScore
          : b.score - a.score,
    );
  return (
    <>
      <AppHeader />
      <main id="main" className="workspace match-workspace shell">
        <div className="workspace-heading">
          <div>
            <h1>
              Your kind of <em>people.</em>
            </h1>
            <p>Different lives. A familiar soundtrack.</p>
          </div>
          <button
            className="button button-outline small"
            onClick={() => void load()}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            Refresh matches
          </button>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}{" "}
            <button onClick={() => void load()} className="text-button">
              Try again
            </button>
          </div>
        )}
        {loading ? (
          <div className="loading-state" role="status">
            <LoaderCircle className="spin" />
            Following your frequency…
          </div>
        ) : (
          profile && (
            <>
              <div className="match-context">
                <div className="context-icon">
                  <TwinMark />
                </div>
                <div>
                  <strong>
                    {profile.discoverable
                      ? `You’re on the map, ${profile.name}.`
                      : "Your profile is still private."}
                  </strong>
                  <p>
                    {profile.discoverable
                      ? `${total} ${total === 1 ? "other listener is" : "other listeners are"} in the matching pool. Come back as the community grows.`
                      : "Finish your profile and turn on discovery to see matches and let your people find you."}
                  </p>
                </div>
                <Link href="/profile">
                  {profile.discoverable
                    ? "Fine-tune your clues"
                    : "Finish my profile"}{" "}
                  <ArrowUpRight size={17} />
                </Link>
              </div>
              <div className="match-toolbar">
                <div
                  className="match-tabs"
                  role="group"
                  aria-label="Match type"
                >
                  <button
                    className={mode === "all" ? "selected" : ""}
                    aria-pressed={mode === "all"}
                    onClick={() => setMode("all")}
                  >
                    All connections
                  </button>
                  <button
                    className={mode === "clues" ? "selected" : ""}
                    aria-pressed={mode === "clues"}
                    onClick={() => setMode("clues")}
                  >
                    Audio Twin clues
                  </button>
                  <button
                    className={mode === "taste" ? "selected" : ""}
                    aria-pressed={mode === "taste"}
                    onClick={() => setMode("taste")}
                  >
                    Similar taste
                  </button>
                </div>
                <label className="match-search">
                  <Search size={17} />
                  <input
                    aria-label="Search matches"
                    placeholder="An artist, a city, a name…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              </div>
              <div className="result-meta">
                <span>
                  {shown.length}{" "}
                  {shown.length === 1
                    ? "possible connection"
                    : "possible connections"}
                </span>
                <span>
                  <SlidersHorizontal size={13} />
                  {mode === "clues"
                    ? "Closest clues first"
                    : mode === "taste"
                      ? "Closest taste first"
                      : "Best fit first"}
                </span>
              </div>
              {shown.length ? (
                <div className="match-list">
                  {shown.map((m, i) => (
                    <MatchCard key={m.profile.id} match={m} index={i} />
                  ))}
                </div>
              ) : (
                <section className="empty-matches">
                  <div className="empty-frequency">
                    <TwinMark />
                    <span />
                    <TwinMark />
                  </div>
                  <h2>
                    {!profile.discoverable
                      ? "Your first connection starts with you."
                      : query
                        ? "No matches for that search."
                        : mode !== "all" && matches.length
                          ? "No connections in this lane yet."
                          : "Your twin could be the next to join."}
                  </h2>
                  <p>
                    {!profile.discoverable
                      ? "Add your music or twin clues, then choose “Put me on the map” in your profile."
                      : query
                        ? "Try another artist, city or name, or clear your search."
                        : "No matching profiles yet. Your details are saved. Add more clues, invite your people, and check back as new listeners join."}
                  </p>
                  <div className="empty-actions">
                    {query ? (
                      <button
                        className="button button-dark"
                        onClick={() => setQuery("")}
                      >
                        Clear search <Search size={17} />
                      </button>
                    ) : (
                      <Link href="/profile" className="button button-dark">
                        {profile.discoverable
                          ? "Add more clues"
                          : "Complete my profile"}
                        <ArrowRight size={18} />
                      </Link>
                    )}
                    <button
                      className="button button-outline"
                      onClick={() => void share()}
                    >
                      {copied ? <Check size={17} /> : <Copy size={17} />}{" "}
                      {copied ? "Invite link copied" : "Copy invite link"}
                    </button>
                  </div>
                  <p className="empty-footnote">
                    Real listeners only. Good things take a little discovery.
                  </p>
                </section>
              )}
              <div className="matching-explainer">
                <Headphones size={22} />
                <div>
                  <h3>A connection, with context.</h3>
                  <p>
                    Music similarity compares your artists, songs and genres.
                    Clue fit compares the Audio Twin details you’ve shared.
                    These are estimates from self-reported profiles, not
                    verified Spotify matches.
                  </p>
                  <details>
                    <summary>How the scores work</summary>
                    <p>
                      Music similarity weighs shared artists at 60%, songs at
                      25%, and genres at 15%, rebalancing when either person has
                      left a category blank. Clue fit compares your twin’s
                      description with another listener’s details, and their
                      clues with yours. The overall fit combines available music
                      and clue evidence. Missing data is not proof of a match.
                    </p>
                  </details>
                </div>
              </div>
            </>
          )
        )}
      </main>
    </>
  );
}
function MatchCard({ match: m, index }: { match: TwinMatch; index: number }) {
  const p = m.profile;
  return (
    <article className="match-card">
      <div className={`match-avatar color-${index % 3}`} aria-hidden="true">
        {p.name.slice(0, 1).toUpperCase()}
        <TwinMark />
      </div>
      <div className="match-person">
        <div className="match-person-heading">
          <div>
            <h2>{p.name}</h2>
            <p className="match-location">
              <MapPin size={14} />
              {[p.city, p.country].filter(Boolean).join(", ") ||
                "Somewhere on your wavelength"}
            </p>
          </div>
          <div className="match-score">
            <strong>
              {m.score}
              <span>%</span>
            </strong>
            <span>OVERALL FIT</span>
          </div>
        </div>
        {p.bio && <p className="match-bio">{p.bio}</p>}
        <div className="score-breakdown">
          <span>
            <span className="score-dot taste" />
            {m.tasteAvailable
              ? `${m.tasteScore}% music similarity`
              : "Music not compared"}
          </span>
          <span>
            <span className="score-dot clues" />
            {m.cluesCompared
              ? `${m.clueScore}% clue fit / ${m.cluesCompared} compared`
              : "No comparable clues"}
          </span>
        </div>
        <div className="artist-chips">
          {p.topArtists.map((artist) => (
            <span
              key={artist}
              className={
                m.sharedArtists.some(
                  (a) => a.toLowerCase() === artist.toLowerCase(),
                )
                  ? "shared"
                  : ""
              }
            >
              {m.sharedArtists.some(
                (a) => a.toLowerCase() === artist.toLowerCase(),
              ) && <Check size={12} />}{" "}
              {artist}
            </span>
          ))}
        </div>
        <details className="match-details">
          <summary>
            Why you might connect <ArrowRight size={15} />
          </summary>
          <ul>
            {m.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {!!p.topSongs.length && (
            <p>
              <strong>On repeat:</strong> {p.topSongs.join(" · ")}
            </p>
          )}
        </details>
        <div className="match-contact">
          {p.spotifyUrl && (
            <a href={p.spotifyUrl} target="_blank" rel="noreferrer">
              Spotify profile <ArrowUpRight size={15} />
            </a>
          )}
          {p.instagram && (
            <a
              href={`https://www.instagram.com/${p.instagram.replace(/^@/, "")}/`}
              target="_blank"
              rel="noreferrer"
            >
              Instagram <ArrowUpRight size={15} />
            </a>
          )}
          {!p.spotifyUrl && !p.instagram && (
            <span>
              <Users size={14} /> This listener hasn’t shared contact links.
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
