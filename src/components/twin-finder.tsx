"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  ImagePlus,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { drift } from "./brand";
import { COUNTRIES } from "@/lib/countries";
import { recognizeWrapped, type TwinCard as CardKind } from "@/lib/ocr";
import {
  LISTENING_TIMES,
  MONTHS,
  STAR_SIGNS,
  emptyProfile,
  type Profile,
  type ProfileInput,
  type TwinAlert,
  type TwinClues,
  type TwinMatch,
  type TwinSearch,
} from "@/lib/types";

type Option = { value: string; label: string };
const signs: Option[] = STAR_SIGNS.map((sign) => ({
  value: sign,
  label: sign,
}));
const times: Option[] = LISTENING_TIMES.map((time) => ({
  value: time,
  label: time[0].toUpperCase() + time.slice(1),
}));
const months: Option[] = MONTHS.map((month, index) => ({
  value: String(index + 1),
  label: month,
}));
const countries: Option[] = COUNTRIES.map((country) => ({
  value: country,
  label: country,
}));
/** Shown in place of a name for someone who chose not to give one. */
const NAMELESS = "Mystery listener";
const cardNames: Record<CardKind, string> = {
  twin: "Audio Twin card",
  song: "twin’s song",
  connection: "“How we’re connected” card",
};
const listing = new Intl.ListFormat("en", { type: "conjunction" });
const MAX_SHOTS = 6;
/** How long an open page waits between checks for news; see where they are used. */
const POLL_EXPECTING = 60_000;
const POLL_IDLE = 5 * 60_000;
const POLL_SLOWEST = 15 * 60_000;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

interface Shot {
  id: string;
  name: string;
  url: string;
  state: "waiting" | "reading" | "done" | "failed";
  progress: number;
  note: string;
  text: string;
}

const blankProfile = (): ProfileInput => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
});
const number = (value: string) => (value ? Number(value) : null);
const blank = (value: string | number | null) => value === "" || value === null;
const place = (city: string, country: string) =>
  [city, country].filter(Boolean).join(", ") || "Somewhere on your wavelength";
async function call(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";

export default function TwinFinder() {
  const picker = useRef<HTMLInputElement>(null);
  const outcome = useRef<HTMLElement>(null);
  const welcome = useRef<HTMLElement>(null);
  // How this visit began: "#twin", "#back" and "#expired" are where emailed links land.
  const arrivedBy = useRef<string | null>(null);
  const shotUrls = useRef(new Set<string>());
  const touched = useRef(false);
  const [profile, setProfile] = useState<ProfileInput>(blankProfile);
  // Twin boxes a screenshot filled in and nobody has typed over since.
  const [read, setRead] = useState<ReadonlySet<keyof TwinClues>>(new Set());
  const [consent, setConsent] = useState(false);
  // Private, so it is kept apart from the answers other listeners are matched on.
  const [email, setEmail] = useState("");
  const [arrival, setArrival] = useState<"" | "back" | "expired">("");
  const [restoreError, setRestoreError] = useState(false);
  const [gone, setGone] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);
  const [search, setSearch] = useState<TwinSearch | null>(null);
  const [shownTwins, setShownTwins] = useState(5);
  const [shownNear, setShownNear] = useState(12);
  const [busy, setBusy] = useState<"" | "saving" | "checking" | "removing">("");
  const [error, setError] = useState("");
  // Removal can be asked for at either end of the page; its outcome shows there.
  const [atTop, setAtTop] = useState(false);
  const [notice, setNotice] = useState<{ text: string; top: boolean } | null>(
    null,
  );
  const [dragging, setDragging] = useState(false);
  const [reveal, setReveal] = useState(0);
  const reading = shots.some(
    (shot) => shot.state === "waiting" || shot.state === "reading",
  );
  // Screenshots are read one after another, long after the click that added
  // them, so that work needs the form as it stands now.
  const latest = useRef({ clues: profile.twinClues, read });
  useEffect(() => {
    latest.current = { clues: profile.twinClues, read };
  }, [profile.twinClues, read]);

  function fill(saved: Profile) {
    const { id, createdAt, updatedAt, ...answers } = saved;
    void [id, createdAt, updatedAt];
    setProfile(answers);
    setRead(new Set());
    setConsent(true);
  }

  // A returning browser picks up where it left off; a new one gets the empty form.
  useEffect(() => {
    let live = true;
    arrivedBy.current ??= window.location.hash;
    const arrived = arrivedBy.current;
    // An emailed link has done its job once it lands; a reload should not replay it.
    if (arrived === "#back" || arrived === "#expired")
      window.history.replaceState(null, "", window.location.pathname);
    call("/api/profile", "GET")
      .then((data) => {
        if (!live) return;
        if (!data.profile) {
          if (["#expired", "#back", "#twin"].includes(arrived))
            setArrival("expired");
          return;
        }
        if (!touched.current) {
          fill(data.profile);
          setEmail(data.search.alert?.email ?? "");
        }
        setSearch(data.search);
        if (arrived === "#twin") setReveal((count) => count + 1);
        if (arrived === "#back") setArrival("back");
      })
      .catch(() => {
        if (live) setRestoreError(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!reveal) return;
    outcome.current?.scrollIntoView({ block: "start" });
    outcome.current
      ?.querySelector<HTMLElement>("h2")
      ?.focus({ preventScroll: true });
  }, [reveal]);
  useEffect(() => {
    if (arrival !== "back") return;
    welcome.current?.scrollIntoView({ block: "start" });
    welcome.current
      ?.querySelector<HTMLElement>("h2")
      ?.focus({ preventScroll: true });
  }, [arrival]);
  useEffect(() => {
    const urls = shotUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  // Keep incoming requests current while leaving unsaved form edits alone.
  // Every check is a search on the server, so they are paced: once a minute
  // while a connection request is waiting on either side, every five minutes
  // otherwise, and less often the longer nothing changes.
  const hasSaved = !!search;
  const expecting = !!search?.twins.some(
    (match) =>
      match.contact?.state === "requested" ||
      match.contact?.state === "incoming",
  );
  const shown = useRef(search);
  useEffect(() => {
    shown.current = search;
  }, [search]);
  useEffect(() => {
    if (!hasSaved) return;
    let live = true;
    let quiet = 0;
    let checkedAt = Date.now();
    let checking = false;
    let timer: ReturnType<typeof setTimeout>;
    const first = expecting ? POLL_EXPECTING : POLL_IDLE;
    const check = () => {
      clearTimeout(timer);
      // A tab nobody is looking at waits; it checks when they come back.
      if (document.visibilityState !== "visible") return;
      checkedAt = Date.now();
      checking = true;
      call("/api/profile", "GET")
        .then((data) => {
          if (!live || !data.search) return;
          if (JSON.stringify(data.search) === JSON.stringify(shown.current))
            quiet++;
          else {
            quiet = 0;
            setSearch(data.search);
          }
        })
        .catch(() => quiet++)
        .finally(() => {
          checking = false;
          if (!live) return;
          timer = setTimeout(
            check,
            Math.min(first * 2 ** Math.max(0, quiet - 2), POLL_SLOWEST),
          );
        });
    };
    const returned = () => {
      // A check already under way sets the next one itself.
      if (checking || document.visibilityState !== "visible") return;
      clearTimeout(timer);
      timer = setTimeout(
        check,
        Math.max(0, checkedAt + POLL_EXPECTING - Date.now()),
      );
    };
    timer = setTimeout(check, first);
    document.addEventListener("visibilitychange", returned);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", returned);
    };
  }, [hasSaved, expecting]);

  function update<K extends keyof ProfileInput>(
    key: K,
    value: ProfileInput[K],
  ) {
    touched.current = true;
    setProfile((current) => ({ ...current, [key]: value }));
  }
  function clue<K extends keyof TwinClues>(key: K, value: TwinClues[K]) {
    touched.current = true;
    setProfile((current) => ({
      ...current,
      twinClues: { ...current.twinClues, [key]: value },
    }));
    // Once someone types in a box it is theirs; a later screenshot leaves it be.
    setRead((current) => {
      if (!current.has(key)) return current;
      const rest = new Set(current);
      rest.delete(key);
      return rest;
    });
  }
  const patchShot = (id: string, change: Partial<Shot>) =>
    setShots((current) =>
      current.map((shot) => (shot.id === id ? { ...shot, ...change } : shot)),
    );

  /**
   * Puts what a screenshot said into the twin boxes. It fills empty boxes and
   * replaces earlier screenshot readings, but never something typed by hand.
   * Returns how many boxes it filled.
   */
  function apply(found: Partial<TwinClues>) {
    const { clues, read: known } = latest.current;
    const keys = (Object.keys(found) as (keyof TwinClues)[]).filter(
      (key) => blank(clues[key]) || known.has(key),
    );
    if (!keys.length) return 0;
    const filled = Object.fromEntries(keys.map((key) => [key, found[key]]));
    touched.current = true;
    // Keeps the next screenshot in step if it finishes before the next render.
    latest.current = {
      clues: { ...clues, ...filled },
      read: new Set([...known, ...keys]),
    };
    setProfile((current) => ({
      ...current,
      twinClues: { ...current.twinClues, ...filled },
    }));
    setRead((current) => new Set([...current, ...keys]));
    return keys.length;
  }
  async function addShots(files: File[]) {
    setError("");
    const usable = files
      .filter(
        (file) =>
          IMAGE_TYPES.includes(file.type) && file.size <= 8 * 1024 * 1024,
      )
      .slice(0, MAX_SHOTS - shots.length);
    if (usable.length < files.length)
      setError(
        `Screenshots need to be PNG, JPG or WebP, under 8 MB each, and ${MAX_SHOTS} at most.`,
      );
    if (picker.current) picker.current.value = "";
    const stamp = Date.now();
    const added = usable.map((file, index): Shot => {
      const url = URL.createObjectURL(file);
      shotUrls.current.add(url);
      return {
        id: `${stamp}-${index}`,
        name: file.name,
        url,
        state: "waiting",
        progress: 0,
        note: "",
        text: "",
      };
    });
    setShots((current) => [...current, ...added]);
    // One at a time: each read spins up its own recognition worker.
    for (const [index, file] of usable.entries()) {
      const { id } = added[index];
      patchShot(id, { state: "reading" });
      try {
        const { text, reading } = await recognizeWrapped(file, (progress) =>
          patchShot(id, { progress }),
        );
        const filled = apply(reading.clues);
        const cards = listing.format(
          reading.cards.map((card) => cardNames[card]),
        );
        patchShot(id, {
          state: "done",
          text,
          note: !reading.cards.length
            ? "We read it, but couldn’t find any twin details in it. You can copy them from the text below."
            : filled
              ? `Found your ${cards} and filled in ${filled} ${filled === 1 ? "box" : "boxes"}. Check them over.`
              : `Found your ${cards}, but those boxes already had your own answers, so we left them alone.`,
        });
      } catch (problem) {
        patchShot(id, { state: "failed", note: message(problem) });
      }
    }
  }
  function removeShot(shot: Shot) {
    URL.revokeObjectURL(shot.url);
    shotUrls.current.delete(shot.url);
    setShots((current) => current.filter((other) => other.id !== shot.id));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setAtTop(false);
    setNotice(null);
    setBusy("saving");
    try {
      const data = await call("/api/profile", "PUT", {
        ...profile,
        email,
        consent,
      });
      fill(data.profile);
      setEmail(data.search.alert?.email ?? "");
      setSearch(data.search);
      setArrival("");
      setGone(false);
      setReveal((count) => count + 1);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy("");
    }
  }
  async function recheck() {
    setError("");
    setAtTop(false);
    setBusy("checking");
    try {
      const data = await call("/api/profile", "GET");
      setSearch(data.search);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy("");
    }
  }
  async function remove(top: boolean) {
    setError("");
    setAtTop(top);
    setBusy("removing");
    try {
      await call("/api/profile", "DELETE");
      setSearch(null);
      setProfile(blankProfile());
      setRead(new Set());
      setConsent(false);
      setEmail("");
      setArrival("");
      setGone(true);
      touched.current = false;
      setNotice({
        text: "You’re out of the search. Everything you entered has been deleted.",
        top,
      });
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy("");
    }
  }

  const clues = profile.twinClues;
  return (
    <>
      {restoreError && (
        <div className="card door shell" role="alert">
          <p>
            We couldn’t load your saved answers. Please reload before entering
            anything again.
          </p>
          <button
            className="button button-ghost small"
            onClick={() => window.location.reload()}
          >
            Reload my answers
          </button>
        </div>
      )}
      {arrival === "back" && search ? (
        <section
          ref={welcome}
          className="card door shell"
          aria-labelledby="door-title"
        >
          <div>
            <h2 id="door-title" tabIndex={-1}>
              Welcome back.
            </h2>
            <p>
              These are the answers you saved. Change anything below and press
              “Update and search again”, or take yourself out of the search.
            </p>
          </div>
          <Leave
            busy={!!busy}
            withEmail={!!search.alert}
            onLeave={() => void remove(true)}
          />
          {error && atTop && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </section>
      ) : (
        !search && !gone && <ReturnDoor expired={arrival === "expired"} />
      )}
      {notice?.top && (
        <p className="form-notice door-notice shell" role="status">
          <Check size={17} />
          {notice.text}
        </p>
      )}
      <form className="finder shell" id="start" onSubmit={submit}>
        <section
          className="card drift"
          style={drift(-1)}
          aria-labelledby="twin-title"
        >
          <header className="card-head">
            <span className="tag">01 · Your twin</span>
            <h2 id="twin-title">Drop in your twin.</h2>
            <p>
              Wrapped shows three screens about your Audio Twin: who they are, a
              song from their library, and how you’re connected. Add screenshots
              of them and we’ll fill in the boxes below. They’re read here in
              your browser and never uploaded.
            </p>
          </header>
          <div
            className={`drop ${dragging ? "dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (!reading) void addShots(Array.from(event.dataTransfer.files));
            }}
          >
            <ImagePlus size={30} strokeWidth={1.5} />
            <strong>Drop your twin screenshots here</strong>
            <button
              type="button"
              className="button button-ghost small"
              onClick={() => picker.current?.click()}
              disabled={reading || shots.length >= MAX_SHOTS}
            >
              {reading ? (
                <>
                  <LoaderCircle className="spin" size={16} /> Reading…
                </>
              ) : (
                "Choose screenshots"
              )}
            </button>
            <small>
              PNG, JPG or WebP · up to {MAX_SHOTS} · they stay on your device
            </small>
            <input
              ref={picker}
              className="sr-only"
              type="file"
              accept={IMAGE_TYPES.join(",")}
              multiple
              tabIndex={-1}
              aria-label="Add twin screenshots"
              onChange={(event) =>
                void addShots(Array.from(event.target.files ?? []))
              }
            />
          </div>
          {!!shots.length && (
            <ul className="shots">
              {shots.map((shot) => (
                <li key={shot.id}>
                  <img src={shot.url} alt="" />
                  <div>
                    <strong>{shot.name}</strong>
                    <span role="status">
                      {shot.state === "waiting"
                        ? "Waiting its turn…"
                        : shot.state === "reading"
                          ? `Reading… ${shot.progress}%`
                          : shot.note}
                    </span>
                    {shot.text && (
                      <details>
                        <summary>See the text we read</summary>
                        <pre>{shot.text}</pre>
                      </details>
                    )}
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${shot.name}`}
                    disabled={shot.state === "reading"}
                    onClick={() => removeShot(shot)}
                  >
                    <X size={17} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="or">
            <span>or</span>
          </p>
          <p className="fine or-note">
            {read.size ? (
              <>
                <i className="read-key" aria-hidden="true" />
                The outlined boxes came from your screenshots. Check them, and
                fix anything we misread.
              </>
            ) : (
              "Type in what the three screens say. Include their country and as many different clues as you can; leave blank anything yours doesn’t show."
            )}
          </p>

          <fieldset className="group">
            <legend>My Audio Twin</legend>
            <div className="fields quad">
              <Field
                label="Twin’s city"
                value={clues.city}
                onChange={(value) => clue("city", value)}
                read={read.has("city")}
                maxLength={80}
                placeholder="Located close to…"
              />
              <Select
                label="Twin’s country"
                value={clues.country}
                onChange={(value) => clue("country", value)}
                read={read.has("country")}
                options={countries}
                empty="Not shown"
              />
              <Field
                label="Twin’s age"
                type="number"
                inputMode="numeric"
                value={clues.age ?? ""}
                onChange={(value) => clue("age", number(value))}
                read={read.has("age")}
                min={13}
                max={110}
              />
              <Select
                label="Twin’s star sign"
                value={clues.starSign}
                onChange={(value) => clue("starSign", value)}
                read={read.has("starSign")}
                options={signs}
                empty="Not shown"
              />
              <Select
                label="Twin usually listens"
                value={clues.listeningTime}
                onChange={(value) => clue("listeningTime", value)}
                read={read.has("listeningTime")}
                options={times}
                empty="Not shown"
              />
              <Select
                label="Twin joined Spotify: month"
                value={clues.joinedMonth ? String(clues.joinedMonth) : ""}
                onChange={(value) => clue("joinedMonth", number(value))}
                read={read.has("joinedMonth")}
                options={months}
                empty="Not shown"
              />
              <Field
                label="Twin joined Spotify: year"
                type="number"
                inputMode="numeric"
                value={clues.joinedYear ?? ""}
                onChange={(value) => clue("joinedYear", number(value))}
                read={read.has("joinedYear")}
                min={2006}
                max={2026}
              />
            </div>
          </fieldset>

          <fieldset className="group">
            <legend>From your twin’s library</legend>
            <div className="fields quad">
              <Field
                className="span-2"
                label="Song title"
                value={clues.song}
                onChange={(value) => clue("song", value)}
                read={read.has("song")}
                maxLength={120}
              />
              <Field
                label="Song artist"
                value={clues.songArtist}
                onChange={(value) => clue("songArtist", value)}
                read={read.has("songArtist")}
                maxLength={120}
              />
              <Field
                label="Times they’ve played it"
                type="number"
                inputMode="numeric"
                value={clues.songPlays ?? ""}
                onChange={(value) => clue("songPlays", number(value))}
                read={read.has("songPlays")}
                min={1}
                max={1000000}
              />
            </div>
          </fieldset>

          <fieldset className="group">
            <legend>How we’re connected</legend>
            <label className={read.has("connection") ? "read" : undefined}>
              What that screen says
              <textarea
                aria-label="What that screen says"
                value={clues.connection}
                onChange={(event) => clue("connection", event.target.value)}
                rows={3}
                maxLength={600}
                placeholder="We both jump from … to … without missing a beat."
              />
            </label>
          </fieldset>
        </section>

        <section
          className="card drift"
          style={drift(-3.5, 9)}
          aria-labelledby="you-title"
        >
          <header className="card-head">
            <span className="tag">02 · About you</span>
            <h2 id="you-title">This is you.</h2>
            <p>
              Your twin’s screens describe you, so this is how they’ll recognise
              you. Only your age and star sign are required, but the more you
              add, the easier you are to find. For your city, give the nearest
              big one: their card only says “close to”.
            </p>
          </header>
          <div className="fields quad">
            <Field
              label="Your age"
              type="number"
              inputMode="numeric"
              value={profile.age ?? ""}
              onChange={(value) => update("age", number(value))}
              required
              min={18}
              max={110}
              placeholder="18 or older"
            />
            <Select
              label="Your star sign"
              value={profile.starSign}
              onChange={(value) => update("starSign", value)}
              options={signs}
              empty="Choose…"
              required
            />
            <Field
              label="Display name"
              value={profile.name}
              onChange={(value) => update("name", value)}
              maxLength={50}
              autoComplete="nickname"
              placeholder="Your Name or Username"
            />
            <Field
              label="Your city"
              value={profile.city}
              onChange={(value) => update("city", value)}
              maxLength={80}
              autoComplete="address-level2"
              placeholder="e.g. London"
            />
            <Select
              label="Your country"
              value={profile.country}
              onChange={(value) => update("country", value)}
              options={countries}
              empty="Choose a country"
              autoComplete="country-name"
            />
            <Select
              label="You usually listen in the…"
              value={profile.listeningTime}
              onChange={(value) => update("listeningTime", value)}
              options={times}
            />
            <Select
              label="You joined Spotify: month"
              value={profile.joinedMonth ? String(profile.joinedMonth) : ""}
              onChange={(value) => update("joinedMonth", number(value))}
              options={months}
            />
            <Field
              label="You joined Spotify: year"
              type="number"
              inputMode="numeric"
              value={profile.joinedYear ?? ""}
              onChange={(value) => update("joinedYear", number(value))}
              min={2006}
              max={2026}
              placeholder="e.g. 2018"
            />
          </div>
        </section>

        <section
          className="card drift"
          style={drift(-6, 9.5)}
          aria-labelledby="hello-title"
        >
          <header className="card-head">
            <span className="tag">03 · Say hello</span>
            <h2 id="hello-title">Leave a way to reach you.</h2>
            <p>
              Both are optional. A possible twin sees your Spotify link. Your
              email gets you a match alert, and a way to delete your answers
              from another device. You can also choose to share it with a match,
              after you both agree.
            </p>
          </header>
          <div className="fields">
            <Field
              label="Spotify profile link"
              type="url"
              value={profile.spotifyUrl}
              onChange={(value) => update("spotifyUrl", value)}
              maxLength={300}
              placeholder="https://open.spotify.com/user/…"
            />
            <Field
              label="Your email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(value) => {
                touched.current = true;
                setEmail(value);
              }}
              maxLength={254}
              autoComplete="email"
              placeholder="name@example.com"
            />
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              required
            />
            <span>
              I’m 18 or older. I’m happy for the name, city and country I give
              to be shown to listeners I match with, and for a possible twin to
              also see my Spotify link, my twin’s song and our “How we’re
              connected” text.
            </span>
          </label>
          {error && !atTop && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && !notice.top && (
            <p className="form-notice" role="status">
              <Check size={17} />
              {notice.text}
            </p>
          )}
          <div className="submit-row">
            <button
              className="button button-primary"
              disabled={!!busy || reading}
            >
              {busy === "saving" ? (
                <>
                  <LoaderCircle className="spin" size={19} /> Searching…
                </>
              ) : (
                <>
                  {search ? "Update and search again" : "Find my twin"}
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </div>
        </section>
      </form>

      {search && (
        <section
          id="twin"
          ref={outcome}
          className="outcome shell"
          aria-label="Your twin search"
        >
          {search.twins.length ? (
            search.twins
              .slice(0, shownTwins)
              .map((match, index) => (
                <TwinCard
                  key={match.profile.id}
                  match={match}
                  first={!index}
                  search={search}
                  onSearch={setSearch}
                />
              ))
          ) : (
            <NoTwin
              search={search}
              onSearch={(found) => {
                setSearch(found);
                setEmail(found.alert?.email ?? "");
              }}
            />
          )}
          {search.twins.length > shownTwins && (
            <button
              className="button button-ghost small"
              onClick={() => setShownTwins((count) => count + 5)}
            >
              Show more possible twins ({search.twins.length - shownTwins}{" "}
              remaining)
            </button>
          )}
          {!search.emailReady && (
            <p className="form-notice" role="status">
              Email is temporarily unavailable. Your answers are saved; check
              back here for matches and requests.
            </p>
          )}
          {!!search.near.length && (
            <div className="near">
              <h3 className="tag">
                {search.twins.length
                  ? "Other close fits"
                  : "Close, but not a clear match"}
              </h3>
              <ul>
                {search.near.slice(0, shownNear).map((match, index) => (
                  <li
                    key={match.profile.id}
                    className="drift"
                    style={drift(-index * 1.7, 8 + (index % 3))}
                  >
                    <div>
                      <strong>{match.profile.name || NAMELESS}</strong>
                      <span>
                        {place(match.profile.city, match.profile.country)}
                      </span>
                    </div>
                    <b>
                      {match.matched}/{match.cluesCompared}
                    </b>
                    <p>{match.evidence[0]}</p>
                  </li>
                ))}
              </ul>
              {search.near.length > shownNear && (
                <button
                  className="button button-ghost small"
                  onClick={() => setShownNear((count) => count + 12)}
                >
                  Show more close fits ({search.near.length - shownNear}{" "}
                  remaining)
                </button>
              )}
            </div>
          )}
          <div className="outcome-actions">
            <button
              type="button"
              className="button button-ghost small"
              onClick={() => void recheck()}
              disabled={!!busy}
            >
              <RefreshCw
                size={16}
                className={busy === "checking" ? "spin" : ""}
              />
              Check again
            </button>
            <Leave
              busy={!!busy}
              withEmail={!!search.alert}
              onLeave={() => void remove(false)}
            />
          </div>
        </section>
      )}
    </>
  );
}

function TwinCard({
  match,
  first,
  search,
  onSearch,
}: {
  match: TwinMatch;
  first: boolean;
  search: TwinSearch;
  onSearch: (search: TwinSearch) => void;
}) {
  const twin = match.profile;
  const card = match.theirCard;
  return (
    <article className="card result-card drift" style={drift(-2, 9)}>
      <div className="result-main">
        <div className="orbs" aria-hidden="true">
          <span className="orb" />
          <span className="orb orb-twin" />
        </div>
        <span className="tag">Possible Audio Twin</span>
        <p className="eyebrow">
          {first ? "A strong clue match" : "Another strong fit"}
        </p>
        <h2 className="mega name" tabIndex={-1}>
          {twin.name || NAMELESS}
        </h2>
        <p className="where">
          <MapPin size={17} /> {place(twin.city, twin.country)}
        </p>
        <div className="stats">
          <p>
            <strong>{match.score}%</strong>
            <span>clue fit</span>
          </p>
          <p>
            <strong>
              {match.matched}/{match.cluesCompared}
            </strong>
            <span>distinct clues line up</span>
          </p>
        </div>
      </div>
      <div className="result-detail">
        <h3>Why we think so</h3>
        <ul className="dotted">
          {match.evidence.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {card && (card.song || !match.sameConnection) && (
          <div className="proof">
            <h4>Check it’s really them</h4>
            {card.song && (
              <p>
                Their Wrapped says their twin has played{" "}
                <strong>{card.song}</strong>
                {card.songArtist && ` by ${card.songArtist}`}
                {card.songPlays
                  ? ` ${card.songPlays} ${card.songPlays === 1 ? "time" : "times"}`
                  : ""}
                . Sound like you?
              </p>
            )}
            {card.connection && !match.sameConnection && (
              <p>
                Their “How we’re connected” screen reads:{" "}
                <q>{card.connection}</q>
              </p>
            )}
          </div>
        )}
        <div className="contact">
          {twin.spotifyUrl ? (
            <a
              className="button button-primary small"
              href={twin.spotifyUrl}
              target="_blank"
              rel="noreferrer"
            >
              Spotify profile <ArrowUpRight size={16} />
            </a>
          ) : null}
        </div>
        <ContactControls match={match} search={search} onSearch={onSearch} />
        <p className="fine">
          Matched on the clues you both entered. Spotify hasn’t confirmed it, so
          use the cards to check together. Clue fit is not an identity
          probability.
        </p>
      </div>
    </article>
  );
}

function ContactControls({
  match,
  search,
  onSearch,
}: {
  match: TwinMatch;
  search: TwinSearch;
  onSearch: (search: TwinSearch) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const state = match.contact?.state ?? "none";
  async function act(
    action: "verify" | "request" | "accept" | "decline" | "revoke",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await call("/api/contact", "POST", {
        action,
        targetId: match.profile.id,
      });
      if (data.search) onSearch(data.search);
      if (action === "verify")
        setNotice(
          "Open the link in your inbox to verify your email, then return here to connect. If you don’t see it, check your spam or junk folder.",
        );
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }
  const button = (
    label: string,
    action: Parameters<typeof act>[0],
    primary = false,
  ) => (
    <button
      type="button"
      className={`button ${primary ? "button-primary" : "button-ghost"} small`}
      disabled={busy}
      onClick={() => void act(action)}
    >
      {label}
    </button>
  );
  return (
    <div
      className="connect-controls"
      aria-label={`Connect with ${match.profile.name || NAMELESS}`}
    >
      <h3>
        {state === "connected"
          ? "You both said yes."
          : state === "incoming"
            ? "They want to connect."
            : "Say hello."}
      </h3>
      {state === "closed" ? (
        <p className="fine">
          This connection is closed. Your email is no longer shared here.
        </p>
      ) : state === "connected" ? (
        <>
          <p>You can now email each other to compare your Wrapped cards.</p>
          <a
            className="contact-address"
            href={`mailto:${match.contact!.email}`}
          >
            {match.contact!.email}
          </a>
          <p className="fine">
            Revoking stops future access here; it cannot take back an address
            already seen.
          </p>
          {button("Revoke email sharing", "revoke")}
        </>
      ) : (
        <>
          <p className="fine">
            Your email is shared with this person only after you both agree.
            Opening a verification link does not agree to share it.
          </p>
          {!search.alert?.email ? (
            <p>Add your email above and save your answers to connect.</p>
          ) : !search.emailVerified ? (
            <>{button("Verify my email", "verify", true)}</>
          ) : state === "requested" ? (
            <>
              <p role="status">Request saved. Waiting for them to agree.</p>
              {button("Withdraw request", "revoke")}
            </>
          ) : (
            <div className="connect-actions">
              {button(
                state === "incoming"
                  ? "Accept & share emails"
                  : "Ask to share emails",
                state === "incoming" ? "accept" : "request",
                true,
              )}
            </div>
          )}
          {state === "incoming" && button("Decline request", "decline")}
        </>
      )}
      {busy && (
        <p className="fine" role="status">
          Saving…
        </p>
      )}
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function NoTwin({
  search,
  onSearch,
}: {
  search: TwinSearch;
  onSearch: (search: TwinSearch) => void;
}) {
  const others = search.listeners;
  return (
    <article className="card result-card drift" style={drift(-2, 9)}>
      <div className="result-main">
        <div className="orbs" aria-hidden="true">
          <span className="orb" />
          <span className="orb orb-missing" />
        </div>
        <span className="tag">Twin status</span>
        <p className="eyebrow">Your twin status</p>
        <h2 className="mega" tabIndex={-1}>
          Not here yet
        </h2>
        <p className="lede">
          No strong clue match yet. Add both countries and at least three
          different details from the card to narrow the search.{" "}
          {others
            ? `${others} other ${others === 1 ? "listener has" : "listeners have"} joined so far.`
            : "You’re the first one here."}{" "}
          Your answers are saved. Matching can find only people who join this
          site.
        </p>
      </div>
      <div className="result-detail">
        <AlertForm alert={search.alert} onSearch={onSearch} />
      </div>
    </article>
  );
}

function AlertForm({
  alert,
  onSearch,
}: {
  alert: TwinAlert | null;
  onSearch: (search: TwinSearch) => void;
}) {
  const [email, setEmail] = useState(alert?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(method: "PUT" | "DELETE") {
    setError("");
    setBusy(true);
    try {
      const data = await call(
        "/api/alert",
        method,
        method === "PUT" ? { email } : undefined,
      );
      if (method === "DELETE") setEmail("");
      onSearch(data.search);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }
  if (alert?.state === "waiting")
    return (
      <div className="alert-saved">
        <BellRing size={26} />
        <h3>You’re on the list.</h3>
        <p role="status">
          We’ll try to email {alert.email} when a possible twin has shared their
          Spotify profile link. If delivery is interrupted, we retry
          automatically.
        </p>
        <p className="fine">
          Check your spam or junk folder too. If our email lands there, mark it
          as “Not spam” or “Not junk” to help future messages reach your inbox.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="text-button"
          onClick={() => void send("DELETE")}
          disabled={busy}
        >
          Remove my email
        </button>
      </div>
    );
  return (
    <form
      className="alert-form"
      onSubmit={(event) => {
        event.preventDefault();
        void send("PUT");
      }}
    >
      <h3>Get an email when they show up.</h3>
      <label>
        Your email
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          aria-label="Email for your alert"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          maxLength={254}
          required
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-primary" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle className="spin" size={18} /> Saving…
          </>
        ) : (
          <>
            Notify me <BellRing size={18} />
          </>
        )}
      </button>
      <p className="fine">
        {alert?.state === "sent" &&
          `We’ve already emailed ${alert.email}. Check your spam or junk folder if you don’t see it. Press “Notify me” for another alert. `}
        {alert?.state === "failed" &&
          `We tried ${alert.email}, but it wouldn’t take our email. Check the address. `}
        One match alert, plus any connection updates you request. Your address
        stays private unless you and a match both agree to share it. It also
        lets you delete your answers from another device.
      </p>
    </form>
  );
}

/** Removing yourself is permanent, so it asks twice. */
function Leave({
  busy,
  withEmail,
  onLeave,
}: {
  busy: boolean;
  withEmail: boolean;
  onLeave: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return confirming ? (
    <div className="confirm" role="group" aria-label="Remove me">
      <span>Delete your answers{withEmail ? " and email" : ""} for good?</span>
      <button
        type="button"
        className="button button-danger small"
        onClick={onLeave}
        disabled={busy}
      >
        Yes, remove me
      </button>
      <button
        type="button"
        className="text-button"
        onClick={() => setConfirming(false)}
      >
        Keep me in
      </button>
    </div>
  ) : (
    <button
      type="button"
      className="text-button"
      onClick={() => setConfirming(true)}
    >
      <Trash2 size={15} /> Remove me from the search
    </button>
  );
}

/**
 * For someone whose browser no longer remembers them. Knowing an address is not
 * proof of owning it, so nothing is shown or removed here: a deletion link goes
 * to that inbox, and they confirm on the page it opens.
 */
function ReturnDoor({ expired }: { expired: boolean }) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expired) return;
    panel.current?.scrollIntoView({ block: "start" });
    panel.current
      ?.querySelector<HTMLElement>("h2")
      ?.focus({ preventScroll: true });
  }, [expired]);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent">("");
  const [error, setError] = useState("");
  async function send(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setState("sending");
    try {
      await call("/api/link", "POST", { email });
      setState("sent");
    } catch (problem) {
      setError(message(problem));
      setState("");
    }
  }
  return (
    <section
      ref={panel}
      className="card door shell drift"
      style={drift(-4.5, 9)}
      aria-labelledby="door-title"
    >
      <div>
        <h2 id="door-title" tabIndex={-1}>
          {expired ? "This link can’t open your answers." : "Been here before?"}
        </h2>
        <p>
          {expired &&
            "That link has run out, or those answers have been removed. "}
          Want to leave the search? Enter the email you saved and we’ll send a
          deletion link. You’ll confirm before anything is removed.
        </p>
      </div>
      {state === "sent" ? (
        <p className="form-notice" role="status">
          <Check size={17} />
          If that address is in the search, a link is on its way. It works for
          an hour. Check your inbox and your spam or junk folder. If you find it
          there, mark it as “Not spam” or “Not junk”.
        </p>
      ) : (
        <form onSubmit={send}>
          <label>
            The email you left
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-label="The email you left"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              maxLength={254}
              required
            />
          </label>
          <button
            className="button button-ghost small"
            disabled={state === "sending"}
          >
            {state === "sending" ? (
              <>
                <LoaderCircle className="spin" size={16} /> Sending…
              </>
            ) : (
              "Email me a link"
            )}
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

type FieldProps = {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  /** Filled in from a screenshot, so worth a second look. */
  read?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">;
const classes = (...names: (string | false | undefined)[]) =>
  names.filter(Boolean).join(" ") || undefined;
function Field({
  label,
  value,
  onChange,
  read,
  className,
  ...props
}: FieldProps) {
  return (
    <label className={classes(className, read && "read")}>
      {label}
      <input
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
    </label>
  );
}
function Select({
  label,
  value,
  onChange,
  options,
  read,
  empty = "Not sure",
  required,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  read?: boolean;
  empty?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <label className={classes(read && "read")}>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        autoComplete={autoComplete}
      >
        <option value="">{empty}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
