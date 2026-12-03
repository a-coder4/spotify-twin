"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  ScanText,
  Trash2,
  Upload as UploadIcon,
} from "lucide-react";
import AppHeader from "./app-header";
import { emptyProfile, type ProfileInput, type Upload } from "@/lib/types";
import { recognizeWrapped, parseWrappedText } from "@/lib/ocr";

const signs = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];
const times = [
  "early morning",
  "morning",
  "afternoon",
  "evening",
  "night",
  "late night",
];
const list = (s: string) =>
  s
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 5);
type MusicFields = { topArtists: string; topSongs: string; genres: string };
export default function ProfileEditor() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const stageTitle = useRef<HTMLHeadingElement>(null);
  const [profile, setProfile] = useState<ProfileInput>({
    ...emptyProfile,
    twinClues: { ...emptyProfile.twinClues },
  });
  const [music, setMusic] = useState<MusicFields>({
    topArtists: "",
    topSongs: "",
    genres: "",
  });
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const r = await fetch("/api/profile");
        if (r.status === 401) {
          router.replace("/login");
          return;
        }
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (live) {
          setProfile(d.profile);
          setMusic({
            topArtists: d.profile.topArtists.join("\n"),
            topSongs: d.profile.topSongs.join("\n"),
            genres: d.profile.genres.join("\n"),
          });
          setUploads(d.uploads);
          setLoading(false);
        }
      } catch (e) {
        if (live) {
          setError(
            e instanceof Error
              ? e.message
              : "Could not load your profile. Refresh to try again.",
          );
          setLoading(false);
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [router]);
  function update<K extends keyof ProfileInput>(
    key: K,
    value: ProfileInput[K],
  ) {
    setProfile((p) => ({ ...p, [key]: value }));
    setNotice("");
  }
  function clue(
    key: keyof ProfileInput["twinClues"],
    value: string | number | null,
  ) {
    setProfile((p) => ({ ...p, twinClues: { ...p.twinClues, [key]: value } }));
    setNotice("");
  }
  function go(n: number) {
    setStep(n);
    setError("");
    setNotice("");
    requestAnimationFrame(() => stageTitle.current?.focus());
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const body = {
        ...profile,
        topArtists: list(music.topArtists),
        topSongs: list(music.topSongs),
        genres: list(music.genres),
      };
      const r = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok)
        throw new Error(d.error || "Could not save. Please try again.");
      setProfile(d.profile);
      if (step < 2) {
        go(step + 1);
        setNotice("Your progress is saved.");
      } else {
        router.push("/matches");
        router.refresh();
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function uploadFiles(files: File[]) {
    setError("");
    setNotice("");
    if (files.length + uploads.length > 4) {
      setError(
        "You can keep up to four screenshots. Remove one before adding more.",
      );
      return;
    }
    setUploading(true);
    try {
      for (const file of files) {
        if (
          !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
          file.size > 8 * 1024 * 1024
        )
          throw new Error("Choose PNG, JPG or WebP images under 8 MB each.");
        const body = new FormData();
        body.append("file", file);
        const r = await fetch("/api/uploads", { method: "POST", body });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setUploads((prev) => [...prev, d.upload]);
      }
      setNotice(
        "Screenshots saved privately. Select “Read text” to extract their details.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Upload failed. Please try again.",
      );
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }
  async function read(upload: Upload) {
    setError("");
    setReading(upload.id);
    setProgress(0);
    try {
      const response = await fetch(upload.url);
      if (!response.ok)
        throw new Error("Could not load your image. Try again.");
      const blob = await response.blob();
      const result = await recognizeWrapped(
        new File([blob], upload.name, { type: blob.type }),
        setProgress,
      );
      setRaw(result.text);
      if (!result.text.trim())
        setNotice(
          "No text found. Try a clearer screenshot, or enter your details below.",
        );
      else
        setNotice("Text is ready. Review it, then apply recognized details.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not read this image. You can still enter details below.",
      );
    } finally {
      setReading(null);
    }
  }
  function applyText() {
    const suggestions = parseWrappedText(raw);
    setMusic((p) => ({
      ...p,
      ...(suggestions.topArtists
        ? { topArtists: suggestions.topArtists.join("\n") }
        : {}),
      ...(suggestions.topSongs
        ? { topSongs: suggestions.topSongs.join("\n") }
        : {}),
      ...(suggestions.genres ? { genres: suggestions.genres.join("\n") } : {}),
    }));
    setProfile((p) => ({
      ...p,
      minutes: suggestions.minutes ?? p.minutes,
      twinClues: { ...p.twinClues, ...suggestions.twinClues },
    }));
    setNotice(
      Object.keys(suggestions).length
        ? "Recognized details applied. Check the fields below and your twin clues before saving."
        : "No labeled details recognized. Use this text to fill in the fields below.",
    );
  }
  async function remove(id: string) {
    setError("");
    try {
      const r = await fetch(`/api/uploads/${id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Could not remove the screenshot. Try again.");
      setUploads((p) => p.filter((u) => u.id !== id));
      setNotice("Screenshot removed.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDeleting(true);
    try {
      const r = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  }
  return (
    <>
      <AppHeader />
      <main id="main" className="workspace shell">
        {loading ? (
          <div className="loading-state" role="status">
            <LoaderCircle className="spin" />
            Loading your listening world…
          </div>
        ) : (
          <>
            <div className="workspace-heading">
              <div>
                <h1>
                  A little more <em>you.</em>
                </h1>
                <p>The better the clues, the closer the connection.</p>
              </div>
              <span
                className={`status-tag ${profile.discoverable ? "active" : ""}`}
              >
                <span />
                {profile.discoverable ? "On the map" : "Private draft"}
              </span>
            </div>
            <div className="editor-layout">
              <aside className="editor-aside">
                <nav aria-label="Profile steps">
                  {["About you", "Your Wrapped", "Your twin’s clues"].map(
                    (name, i) => (
                      <button
                        key={name}
                        className={step === i ? "selected" : ""}
                        aria-current={step === i ? "step" : undefined}
                        onClick={() => go(i)}
                      >
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        {name}
                        <ArrowRight size={16} />
                      </button>
                    ),
                  )}
                </nav>
                <div className="aside-note">
                  <LockKeyhole size={19} />
                  <p>
                    Only what you choose.
                    <br />
                    Your email and screenshots stay private.
                  </p>
                  <Link href="/privacy">How we use your data</Link>
                </div>
              </aside>
              <section className="editor-main">
                <form onSubmit={save}>
                  <div className="form-heading">
                    <span>STEP {step + 1} OF 3</span>
                    <h2 ref={stageTitle} tabIndex={-1}>
                      {
                        [
                          "Meet the person behind the playlist.",
                          "Your year, on record.",
                          "Who’s on the other end?",
                        ][step]
                      }
                    </h2>
                    <p>
                      {
                        [
                          "Share the basics so your twin’s clues can point back to you.",
                          "Add your screenshots, then check your listening details. Manual entry works too.",
                          "Copy what Spotify told you about your Audio Twin. Leave anything you don’t know blank.",
                        ][step]
                      }
                    </p>
                  </div>
                  {step === 0 && (
                    <div className="form-grid">
                      <Field
                        label="Display name"
                        value={profile.name}
                        onChange={(v) => update("name", v)}
                        required
                        maxLength={50}
                        autoComplete="nickname"
                      />
                      <Field
                        label="Your age"
                        type="number"
                        value={profile.age ?? ""}
                        onChange={(v) => update("age", v ? Number(v) : null)}
                        min={18}
                        max={110}
                        placeholder="18 or older"
                      />
                      <Field
                        label="Your city"
                        value={profile.city}
                        onChange={(v) => update("city", v)}
                        maxLength={80}
                        autoComplete="address-level2"
                        placeholder="e.g. London"
                      />
                      <Field
                        label="Your country"
                        value={profile.country}
                        onChange={(v) => update("country", v)}
                        maxLength={80}
                        autoComplete="country-name"
                        placeholder="e.g. United Kingdom"
                      />
                      <Select
                        label="Your star sign"
                        value={profile.starSign}
                        onChange={(v) => update("starSign", v)}
                        options={signs}
                      />
                      <Select
                        label="You listen most in the…"
                        value={profile.listeningTime}
                        onChange={(v) => update("listeningTime", v)}
                        options={times}
                      />
                      <Field
                        label="Year you joined Spotify"
                        type="number"
                        value={profile.joinedYear ?? ""}
                        onChange={(v) =>
                          update("joinedYear", v ? Number(v) : null)
                        }
                        min={2006}
                        max={2026}
                        placeholder="e.g. 2018"
                      />
                      <label className="full-width">
                        A little about you{" "}
                        <span className="optional">optional</span>
                        <textarea
                          value={profile.bio}
                          onChange={(e) => update("bio", e.target.value)}
                          maxLength={280}
                          rows={3}
                          placeholder="Probably listening to the same album for the seventh time."
                        />
                        <small>{profile.bio.length}/280</small>
                      </label>
                    </div>
                  )}
                  {step === 1 && (
                    <>
                      <div
                        className={`upload-zone ${drag ? "dragging" : ""}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDrag(true);
                        }}
                        onDragLeave={() => setDrag(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDrag(false);
                          if (!uploading)
                            void uploadFiles(Array.from(e.dataTransfer.files));
                        }}
                      >
                        <ImagePlus size={30} strokeWidth={1.4} />
                        <strong>Your Wrapped goes here.</strong>
                        <p>
                          Audio Twin cards, top artists, top songs. Up to 4
                          images.
                        </p>
                        <button
                          type="button"
                          className="button button-dark small"
                          onClick={() => input.current?.click()}
                          disabled={uploading || uploads.length >= 4}
                        >
                          {uploading ? (
                            <LoaderCircle className="spin" size={16} />
                          ) : (
                            <UploadIcon size={16} />
                          )}{" "}
                          {uploading ? "Uploading…" : "Choose screenshots"}
                        </button>
                        <small>
                          PNG, JPG or WebP · up to 8 MB each · only visible to
                          you
                        </small>
                        <input
                          ref={input}
                          className="sr-only"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          aria-label="Upload Wrapped screenshots"
                          onChange={(e) =>
                            void uploadFiles(Array.from(e.target.files ?? []))
                          }
                        />
                      </div>
                      {!!uploads.length && (
                        <ul className="upload-list">
                          {uploads.map((u) => (
                            <li key={u.id}>
                              <img
                                src={u.url}
                                alt={`Your uploaded screenshot: ${u.name}`}
                              />
                              <div>
                                <strong>{u.name}</strong>
                                <small>
                                  Private screenshot ·{" "}
                                  {Math.max(1, Math.round(u.size / 1024))} KB
                                </small>
                                <button
                                  type="button"
                                  className="text-button"
                                  disabled={!!reading}
                                  onClick={() => void read(u)}
                                >
                                  {reading === u.id ? (
                                    <>
                                      <LoaderCircle
                                        className="spin"
                                        size={14}
                                      />
                                      Reading… {progress}%
                                    </>
                                  ) : (
                                    <>
                                      <ScanText size={15} />
                                      Read text
                                    </>
                                  )}
                                </button>
                              </div>
                              <button
                                className="icon-button"
                                type="button"
                                disabled={reading === u.id}
                                onClick={() => void remove(u.id)}
                                aria-label={`Remove ${u.name}`}
                              >
                                <Trash2 size={17} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {raw && (
                        <div className="ocr-review">
                          <label>
                            Review the extracted text
                            <textarea
                              aria-label="Review the extracted text"
                              rows={7}
                              value={raw}
                              onChange={(e) => setRaw(e.target.value)}
                              maxLength={20000}
                            />
                          </label>
                          <p>
                            Text recognition can make mistakes. Labeled lists
                            and clues are suggested; nothing is applied until
                            you choose.
                          </p>
                          <button
                            type="button"
                            className="button button-outline small"
                            onClick={applyText}
                          >
                            Apply recognized details <Check size={16} />
                          </button>
                        </div>
                      )}
                      <div className="form-divider">
                        <span>Your listening details</span>
                        <small>
                          Up to five entries per list, one per line.
                        </small>
                      </div>
                      <div className="form-grid">
                        <label>
                          Top artists
                          <textarea
                            aria-label="Top artists"
                            name="topArtists"
                            value={music.topArtists}
                            onChange={(e) =>
                              setMusic((p) => ({
                                ...p,
                                topArtists: e.target.value,
                              }))
                            }
                            rows={5}
                            maxLength={604}
                            placeholder={
                              "Your #1 artist\nYour #2 artist\nYour #3 artist"
                            }
                          />
                        </label>
                        <label>
                          Top songs
                          <textarea
                            aria-label="Top songs"
                            name="topSongs"
                            value={music.topSongs}
                            onChange={(e) =>
                              setMusic((p) => ({
                                ...p,
                                topSongs: e.target.value,
                              }))
                            }
                            rows={5}
                            maxLength={604}
                            placeholder={
                              "Song — Artist\nSong — Artist\nSong — Artist"
                            }
                          />
                        </label>
                        <label>
                          Top genres
                          <textarea
                            aria-label="Top genres"
                            name="genres"
                            value={music.genres}
                            onChange={(e) =>
                              setMusic((p) => ({
                                ...p,
                                genres: e.target.value,
                              }))
                            }
                            rows={3}
                            maxLength={604}
                            placeholder={"Indie pop\nAlternative R&B"}
                          />
                        </label>
                        <Field
                          label="Minutes listened"
                          type="number"
                          value={profile.minutes ?? ""}
                          onChange={(v) =>
                            update("minutes", v ? Number(v) : null)
                          }
                          min={0}
                          max={527040}
                          placeholder="e.g. 42350"
                        />
                      </div>
                    </>
                  )}
                  {step === 2 && (
                    <>
                      <div className="clue-intro">
                        <ScanText size={21} />
                        <p>
                          These details describe <strong>your twin</strong>, not
                          you. Find them on your 2026 Wrapped Audio Twin card.
                        </p>
                      </div>
                      <div className="form-grid">
                        <Field
                          label="Twin’s city"
                          value={profile.twinClues.city}
                          onChange={(v) => clue("city", v)}
                          maxLength={80}
                          placeholder="The city on their card"
                        />
                        <Field
                          label="Twin’s country"
                          value={profile.twinClues.country}
                          onChange={(v) => clue("country", v)}
                          maxLength={80}
                          placeholder="If shown"
                        />
                        <Field
                          label="Twin’s age"
                          type="number"
                          value={profile.twinClues.age ?? ""}
                          onChange={(v) => clue("age", v ? Number(v) : null)}
                          min={18}
                          max={110}
                        />
                        <Select
                          label="Twin’s star sign"
                          value={profile.twinClues.starSign}
                          onChange={(v) => clue("starSign", v)}
                          options={signs}
                        />
                        <Select
                          label="Twin’s listening time"
                          value={profile.twinClues.listeningTime}
                          onChange={(v) => clue("listeningTime", v)}
                          options={times}
                        />
                        <Field
                          label="Year your twin joined Spotify"
                          type="number"
                          value={profile.twinClues.joinedYear ?? ""}
                          onChange={(v) =>
                            clue("joinedYear", v ? Number(v) : null)
                          }
                          min={2006}
                          max={2026}
                        />
                        <div className="full-width">
                          <Field
                            label="The song your twin gave you"
                            value={profile.twinClues.song}
                            onChange={(v) => clue("song", v)}
                            maxLength={120}
                            placeholder="Song — Artist"
                          />
                        </div>
                      </div>
                      <div className="form-divider">
                        <span>Leave a way to say hello</span>
                        <small>Optional, and always your choice.</small>
                      </div>
                      <div className="form-grid">
                        <Field
                          label="Spotify profile link"
                          type="url"
                          value={profile.spotifyUrl}
                          onChange={(v) => update("spotifyUrl", v)}
                          placeholder="https://open.spotify.com/user/…"
                          maxLength={300}
                        />
                        <Field
                          label="Instagram username"
                          value={profile.instagram}
                          onChange={(v) => update("instagram", v)}
                          placeholder="@yourusername"
                          maxLength={30}
                        />
                      </div>
                      <div className="visibility-options">
                        <label className="check-label">
                          <input
                            type="checkbox"
                            checked={profile.shareContact}
                            onChange={(e) =>
                              update("shareContact", e.target.checked)
                            }
                          />
                          <span>
                            Show my contact links to people I match with.
                          </span>
                        </label>
                        <label className="check-label">
                          <input
                            type="checkbox"
                            checked={profile.discoverable}
                            onChange={(e) =>
                              update("discoverable", e.target.checked)
                            }
                          />
                          <span>
                            <strong>Put me on the map.</strong> I’m 18+ and want
                            my profile to be discoverable for matching. My email
                            and screenshots stay private.
                          </span>
                        </label>
                      </div>
                    </>
                  )}
                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}
                  {notice && (
                    <p className="form-notice" role="status">
                      <Check size={16} />
                      {notice}
                    </p>
                  )}
                  <div className="form-actions">
                    {step > 0 ? (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => go(step - 1)}
                      >
                        <ArrowLeft size={17} />
                        Back
                      </button>
                    ) : (
                      <span className="fine-print">
                        You can edit this any time.
                      </span>
                    )}
                    <button
                      className="button button-dark"
                      disabled={saving || uploading || !!reading}
                    >
                      {saving ? (
                        <>
                          <LoaderCircle size={18} className="spin" />
                          Saving…
                        </>
                      ) : (
                        <>
                          {step === 2
                            ? "Save & find my twin"
                            : "Save & continue"}
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>
                  </div>
                </form>
                <details className="account-controls">
                  <summary>Privacy & account controls</summary>
                  <p>
                    Your profile visibility is set in step 3. Turning it off
                    removes you from other people’s results. Export or delete
                    your data below.
                  </p>
                  <a
                    className="text-button"
                    href="/api/account/export"
                    download
                  >
                    <Download size={16} />
                    Download my data
                  </a>
                  <details className="delete-account">
                    <summary>Delete my account</summary>
                    <p>
                      This permanently removes your profile, saved images, and
                      account. Enter your password to confirm.
                    </p>
                    <form onSubmit={deleteAccount}>
                      <label>
                        Confirm your password
                        <input
                          type="password"
                          required
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          autoComplete="current-password"
                        />
                      </label>
                      <button
                        className="button button-danger small"
                        disabled={deleting}
                      >
                        {deleting
                          ? "Deleting…"
                          : "Permanently delete my account"}
                      </button>
                    </form>
                  </details>
                </details>
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}
type FieldProps = {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">;
function Field({ label, value, onChange, ...props }: FieldProps) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Not sure / prefer not to say</option>
        {options.map((v) => (
          <option key={v} value={v}>
            {v[0].toUpperCase() + v.slice(1)}
          </option>
        ))}
      </select>
    </label>
  );
}
