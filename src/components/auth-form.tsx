"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, LoaderCircle, Eye, EyeOff } from "lucide-react";
import { Header, TwinMark } from "./brand";
export default function AuthForm({ mode }: { mode: "join" | "login" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const join = mode === "join";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const fields = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/auth/${join ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fields.get("name"),
          email: fields.get("email"),
          password: fields.get("password"),
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || "Something went wrong. Please try again.",
        );
      router.push(join ? "/profile" : "/matches");
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to connect. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <>
      <Header simple />
      <main id="main" className="auth-layout shell">
        <section className="auth-story">
          <h1>
            {join ? (
              <>
                Your people.
                <br />
                Your <em>frequency.</em>
              </>
            ) : (
              <>
                Back for
                <br />
                an <em>encore?</em>
              </>
            )}
          </h1>
          <p>
            {join
              ? "Start with you. We’ll help you find the person at the other end of the playlist."
              : "Your music, your clues, and your next connection are right where you left them."}
          </p>
          <div className="auth-symbol">
            <TwinMark />
            <span>STRANGERS, UNTIL THE FIRST SONG.</span>
          </div>
        </section>
        <section className="auth-form-section">
          <h2>{join ? "Let’s put you on the map." : "Welcome back."}</h2>
          <p>
            {join
              ? "Create your Spotify Twin account."
              : "Sign in to your Spotify Twin account."}
          </p>
          <form onSubmit={submit} className="form-stack">
            {join && (
              <label>
                Display name
                <input
                  name="name"
                  autoComplete="nickname"
                  placeholder="What should your twin call you?"
                  required
                  minLength={2}
                  maxLength={40}
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                maxLength={254}
                required
              />
            </label>
            <label>
              Password
              <div className="password-field">
                <input
                  type={visible ? "text" : "password"}
                  name="password"
                  autoComplete={join ? "new-password" : "current-password"}
                  placeholder={
                    join ? "At least 10 characters" : "Your password"
                  }
                  minLength={join ? 10 : 1}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Hide password" : "Show password"}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            {join && (
              <label className="check-label">
                <input type="checkbox" required />
                <span>
                  I’m 18 or older and have read the{" "}
                  <Link href="/privacy">privacy information</Link>.
                </span>
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-dark" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={18} />
                  {join ? "Creating your account…" : "Signing in…"}
                </>
              ) : (
                <>
                  {join ? "Create my account" : "Log in"}
                  <ArrowUpRight size={18} />
                </>
              )}
            </button>
          </form>
          <p className="auth-switch">
            {join ? "Already on the map?" : "New around here?"}{" "}
            <Link href={join ? "/login" : "/join"}>
              {join ? "Log in" : "Find your twin"}
            </Link>
          </p>
          <p className="fine-print">
            An independent community. Use a password unique to this site. Your
            Spotify login is never needed.
          </p>
        </section>
      </main>
    </>
  );
}
