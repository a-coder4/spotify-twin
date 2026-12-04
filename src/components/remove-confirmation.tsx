"use client";
import { useState } from "react";
export default function RemoveConfirmation({
  token,
  valid,
}: {
  token: string;
  valid: boolean;
}) {
  const [state, setState] = useState<"ready" | "deleting" | "deleted" | "kept">(
    "ready",
  );
  const [error, setError] = useState("");
  async function remove() {
    setState("deleting");
    setError("");
    try {
      const response = await fetch("/api/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, confirmed: true }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Deletion failed. Please try again.");
      setState("deleted");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to connect. Please try again.",
      );
      setState("ready");
    }
  }
  return (
    <section className="card prose" aria-labelledby="remove-title">
      <h1 id="remove-title" className="title">
        {!valid
          ? "This link is no longer available."
          : state === "deleted"
            ? "You’re out of the search."
            : state === "kept"
              ? "You’re still in the search."
              : "Delete yourself from the search?"}
      </h1>
      {!valid ? (
        <p>
          The link expired, your email changed, or your profile was already
          removed. Request a fresh deletion email if you still need one.
        </p>
      ) : state === "deleted" ? (
        <p role="status">
          Your saved answers, email, pending notifications and access links have
          been deleted. You can close this tab.
        </p>
      ) : state === "kept" ? (
        <p role="status">Nothing was deleted. You can close this tab.</p>
      ) : (
        <>
          <p>
            This permanently deletes your saved answers, email and pending
            notifications. Your profile will disappear from other listeners’
            matches, and your access links will stop working.
          </p>
          <p>This can’t be undone.</p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="connect-actions">
            <button
              className="button button-danger"
              onClick={() => void remove()}
              disabled={state === "deleting"}
            >
              {state === "deleting" ? "Deleting…" : "Yes, delete me"}
            </button>
            <button
              className="button button-ghost"
              onClick={() => setState("kept")}
              disabled={state === "deleting"}
            >
              Keep me in the search
            </button>
          </div>
        </>
      )}
    </section>
  );
}
