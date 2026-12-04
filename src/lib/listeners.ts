import { randomUUID } from "node:crypto";
import {
  emailReady,
  linkOrigin,
  verificationEmail,
  sendEmail,
  twinAlertEmail,
  contactEmail,
  removalEmail,
  spotifyProfileLink,
} from "./email";
import { matchProfiles } from "./matching";
import { allow, ApiError, createLink, refund, revokeLink } from "./server";
import { store, type Listener, type MailKind, type MailTask } from "./store";
import type { ProfileInput, TwinSearch, TwinMatch } from "./types";

export const getListener = (id: string) => store().get(id);
const task = (): MailTask => ({
  id: randomUUID(),
  state: "queued",
  attempts: 0,
  availableAt: Date.now(),
  leaseUntil: 0,
  leaseId: "",
});

export async function saveListener(
  id: string | null,
  input: ProfileInput,
  email: string,
): Promise<Listener> {
  const now = new Date().toISOString();
  const listenerId = id ?? randomUUID();
  const saved = await store().update(listenerId, (current) => ({
    ...current,
    profile: {
      ...input,
      id: listenerId,
      createdAt: current?.profile.createdAt ?? now,
      updatedAt: now,
    },
    email,
    alert: !email
      ? null
      : current?.email === email
        ? (current.alert ?? "waiting")
        : "waiting",
    verifiedEmail:
      current?.email === email ? (current.verifiedEmail ?? "") : "",
    contacts: current?.email === email ? (current.contacts ?? {}) : {},
    mail: current?.email === email ? (current.mail ?? {}) : {},
  }));
  return saved!;
}
export async function removeListener(id: string, expectedEmail?: string) {
  if (!(await store().remove(id, expectedEmail))) return false;
  // Their own choices went with them; this takes back what others chose about them.
  await Promise.all(
    (await store().contactsAbout(id)).map((other) =>
      store().update(other, (current) => {
        if (!current || !(id in (current.contacts ?? {}))) return null;
        const contacts = { ...current.contacts };
        delete contacts[id];
        return { ...current, contacts };
      }),
    ),
  );
  return true;
}
export function setEmail(id: string, email: string) {
  return store().update(id, (current) => {
    if (!current) return null;
    const same = current.email === email;
    const mail = same ? { ...current.mail } : {};
    delete mail.alert;
    return {
      ...current,
      email,
      alert: email ? "waiting" : null,
      mail,
      verifiedEmail: same ? (current.verifiedEmail ?? "") : "",
      contacts: same ? (current.contacts ?? {}) : {},
    };
  });
}
function contactStatus(
  source: Listener,
  other: Listener,
): TwinMatch["contact"] {
  const ours = source.contacts?.[other.profile.id];
  const theirs = other.contacts?.[source.profile.id];
  if (ours === false || theirs === false) return { state: "closed" };
  if (
    ours &&
    theirs &&
    source.email &&
    source.verifiedEmail === source.email &&
    other.email &&
    other.verifiedEmail === other.email
  )
    return { state: "connected", email: other.email };
  return { state: ours ? "requested" : theirs ? "incoming" : "none" };
}
/**
 * Compares `source` with the listeners the search index turns up for them.
 * `counting` adds how many listeners there are in all, for the page to show.
 */
async function compare(source: Listener, counting = true) {
  const [others, total] = await Promise.all([
    store().candidates(source.profile),
    counting ? store().count() : 0,
  ]);
  const found = others
    .map((other) => {
      const match = matchProfiles(source.profile, other.profile);
      if (match.isTwin) match.contact = contactStatus(source, other);
      return { other, match };
    })
    .sort(
      (a, b) =>
        b.match.score - a.match.score ||
        b.match.matched - a.match.matched ||
        a.match.profile.name.localeCompare(b.match.profile.name) ||
        a.match.profile.id.localeCompare(b.match.profile.id),
    );
  const search: TwinSearch = {
    twins: found.map(({ match }) => match).filter((match) => match.isTwin),
    // Three clues agree and the countries allow it, but too much else differs.
    near: found
      .map(({ match }) => match)
      .filter((match) => !match.isTwin && match.closeFit),
    listeners: Math.max(0, total - 1),
    alert:
      source.email && source.alert
        ? {
            email: source.email,
            state: source.alert === "queued" ? "waiting" : source.alert,
          }
        : null,
    emailReady: emailReady(),
    emailVerified: !!source.email && source.verifiedEmail === source.email,
  };
  return {
    search,
    twins: found.filter(({ match }) => match.isTwin).map(({ other }) => other),
  };
}
export async function searchTwins(source: Listener) {
  return (await compare(source)).search;
}
export async function searchAndQueue(source: Listener) {
  const { search, twins } = await compare(source);
  // Only someone still waiting for their alert is worth a write; the update
  // below checks again, in case that changed since they were read.
  const waiting = (listener: Listener) =>
    !!listener.email && listener.alert === "waiting";
  const notify = spotifyProfileLink(source.profile.spotifyUrl)
    ? twins.filter(waiting)
    : [];
  // Include the searcher: adding an email after their twin joined must work too.
  if (
    waiting(source) &&
    twins.some((twin) => spotifyProfileLink(twin.profile.spotifyUrl))
  )
    notify.push(source);
  if (notify.length)
    await Promise.all(
      notify.map((listener) =>
        store().update(listener.profile.id, (current) =>
          current?.email && current.alert === "waiting"
            ? {
                ...current,
                alert: "queued",
                mail: { ...current.mail, alert: task() },
              }
            : null,
        ),
      ),
    );
  return search;
}
/** Queues the email-bound link someone asked for: one to verify their address, or one to delete their answers. */
export async function sendReturnLinks(
  email: string,
  kind: "return" | "remove" = "return",
) {
  if (!emailReady() || !linkOrigin()) return;
  if (!(await allow(`return:${email}`, 3, 3600))) return;
  const found = await store().byEmail(email);
  await Promise.all(
    found.map(({ profile }) =>
      store().update(profile.id, (current) => {
        if (!current || current.email !== email) return null;
        if (current.mail?.[kind] && current.mail[kind].state !== "failed")
          return null;
        return { ...current, mail: { ...current.mail, [kind]: task() } };
      }),
    ),
  );
  await deliverAlerts();
}
/** An explicit per-person agreement. No address is exposed by a unilateral request. */
export async function changeContact(
  id: string,
  targetId: string,
  action: "request" | "accept" | "decline" | "revoke",
) {
  const [source, target] = await Promise.all([
    store().get(id),
    store().get(targetId),
  ]);
  if (!source)
    throw new ApiError(401, "Your saved answers are no longer available.");
  if (!target || id === targetId)
    throw new ApiError(404, "This listener is no longer available.");
  const agrees = action === "request" || action === "accept";
  if (agrees) {
    if (!source.email || source.verifiedEmail !== source.email)
      throw new ApiError(403, "Verify your saved email before connecting.");
    if (!matchProfiles(source.profile, target.profile).isTwin)
      throw new ApiError(
        409,
        "Your clues no longer line up. Search again before connecting.",
      );
    if (target.contacts?.[id] === false)
      throw new ApiError(409, "This connection is closed.");
    if (action === "accept" && !target.contacts?.[id])
      throw new ApiError(409, "This request was withdrawn. Check again.");
    if (
      Object.keys(source.contacts ?? {}).length >= 100 &&
      !(targetId in (source.contacts ?? {}))
    )
      throw new ApiError(429, "You have reached the connection limit.");
  }
  const updated = await store().update(id, (current) => {
    if (
      !current ||
      (agrees && (!current.email || current.verifiedEmail !== current.email))
    )
      return null;
    return {
      ...current,
      contacts: { ...current.contacts, [targetId]: agrees },
    };
  });
  if (!updated)
    throw new ApiError(409, "Your email changed. Verify it and try again.");
  // Coalesce notices; repeated requests cannot keep generating emails.
  if (agrees && !source.contacts?.[targetId])
    await store().update(targetId, (current) =>
      current?.email &&
      current.contacts?.[id] !== false &&
      !current.mail?.contact
        ? { ...current, mail: { ...current.mail, contact: task() } }
        : null,
    );
  return searchTwins(updated);
}
/** Most older listeners filed in the search index after any one request. */
const REINDEX_BATCH = 20;
/**
 * What follows a response, and what the hourly retry runs: file answers saved
 * before the search index existed, then send the email that is due.
 */
export async function catchUp() {
  try {
    await store().reindex(REINDEX_BATCH);
  } catch {
    console.error(
      "spotifindmytwin: filing older answers was interrupted; it will resume.",
    );
  }
  return deliverAlerts();
}
/**
 * Durable outbox. Claims expire after two minutes, so a killed function is
 * recoverable. Only an SMTP acknowledgement marks an alert sent. SMTP cannot
 * guarantee exactly-once delivery if a process dies after that acknowledgement;
 * a stable Message-ID helps mail clients identify a retried message.
 */
export async function deliverAlerts() {
  const origin = linkOrigin();
  if (!emailReady() || !origin) return { sent: 0, retried: 0 };
  const stats = { sent: 0, retried: 0 };
  const deadline = Date.now() + 45_000;
  for (const queued of await store().queued()) {
    if (Date.now() > deadline) break;
    for (const kind of ["remove", "return", "contact", "alert"] as MailKind[]) {
      if (Date.now() > deadline) break;
      // Nothing of this kind was waiting when they were read, so there is
      // nothing to claim. Anything added since is picked up by the next run.
      if (
        !queued.mail?.[kind] &&
        !(kind === "alert" && queued.alert === "queued")
      )
        continue;
      const leaseId = randomUUID();
      const claimed = await store().update(queued.profile.id, (current) => {
        if (!current?.email) return null;
        const job =
          current.mail?.[kind] ??
          (kind === "alert" && current.alert === "queued" ? task() : null);
        if (
          !job ||
          job.state === "failed" ||
          job.availableAt > Date.now() ||
          (job.state === "sending" && job.leaseUntil > Date.now())
        )
          return null;
        return {
          ...current,
          mail: {
            ...current.mail,
            [kind]: {
              ...job,
              state: "sending",
              leaseId,
              leaseUntil: Date.now() + 120_000,
              attempts: job.attempts + 1,
            },
          },
        };
      });
      if (!claimed) continue;
      const job = claimed.mail![kind]!;
      let outcome: "sent" | "refused" | "failed" | "cancelled" | "limited" =
        "failed";
      let token = "";
      // The daily allowance this attempt used up, to hand back if nothing is sent.
      let counted = "";
      try {
        const latest = await store().get(claimed.profile.id);
        if (
          !latest ||
          latest.email !== claimed.email ||
          latest.mail?.[kind]?.leaseId !== leaseId
        )
          continue;
        const requestedLink = kind === "return" || kind === "remove";
        const matches = requestedLink
          ? null
          : (await compare(latest, false)).search;
        const linkedTwin = matches?.twins.find((match) =>
          spotifyProfileLink(match.profile.spotifyUrl),
        );
        const relevant =
          requestedLink ||
          (kind === "alert"
            ? !!linkedTwin
            : matches?.twins.some((match) =>
                ["incoming", "connected"].includes(match.contact?.state ?? ""),
              ));
        // No address gets more than two alerts, or two notices, in a day.
        const allowance = requestedLink ? "" : `${kind}:${claimed.email}`;
        if (!relevant) outcome = "cancelled";
        else if (allowance && !(await allow(allowance, 2, 86_400)))
          outcome = "limited";
        else {
          counted = allowance;
          if (kind !== "alert")
            token = await createLink(
              claimed.profile.id,
              kind === "remove"
                ? "remove"
                : kind === "return"
                  ? "return"
                  : "alert",
            );
          const url = `${origin}/${kind === "remove" ? "remove" : "t"}/${token}`;
          const message =
            kind === "alert"
              ? twinAlertEmail(claimed.email, linkedTwin!.profile)
              : kind === "remove"
                ? removalEmail(claimed.email, url)
                : kind === "contact"
                  ? contactEmail(claimed.email, url)
                  : verificationEmail(claimed.email, url);
          outcome = await sendEmail({
            ...message,
            messageId: `<${job.id}@${new URL(origin).hostname}>`,
          });
        }
      } catch {
        console.error(
          "spotifindmytwin: delivery interrupted; the outbox will retry.",
        );
      }
      if (token && outcome !== "sent") await revokeLink(token);
      // An outage must not use up the day's allowance and hold the retry back.
      if (counted && outcome !== "sent") await refund(counted);
      await store().update(claimed.profile.id, (current) => {
        if (
          !current ||
          current.email !== claimed.email ||
          current.mail?.[kind]?.leaseId !== leaseId
        )
          return null;
        const mail = { ...current.mail };
        if (outcome === "sent" || outcome === "cancelled") delete mail[kind];
        else
          mail[kind] = {
            ...job,
            state: outcome === "refused" ? "failed" : "queued",
            leaseId: "",
            leaseUntil: 0,
            availableAt:
              Date.now() +
              (outcome === "limited"
                ? 86_400_000
                : Math.min(
                    3_600_000,
                    60_000 * 2 ** Math.min(job.attempts - 1, 6),
                  )),
          };
        return {
          ...current,
          mail,
          alert:
            kind !== "alert"
              ? current.alert
              : outcome === "sent"
                ? "sent"
                : outcome === "cancelled"
                  ? "waiting"
                  : outcome === "refused"
                    ? "failed"
                    : "queued",
        };
      });
      if (outcome === "sent") stats.sent++;
      if (outcome === "failed" || outcome === "limited") stats.retried++;
    }
  }
  return stats;
}
