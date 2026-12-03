import { randomUUID } from "node:crypto";
import {
  emailReady,
  linkOrigin,
  returnEmail,
  sendEmail,
  twinAlertEmail,
} from "./email";
import { keysToSearch, matchProfiles } from "./matching";
import { allow, createLink, revokeLink } from "./server";
import { store, type AlertState, type Listener } from "./store";
import type { ProfileInput, TwinSearch } from "./types";

export function getListener(id: string) {
  return store().get(id);
}
/** Creates the listener when `id` is null, otherwise replaces their answers. */
export async function saveListener(
  id: string | null,
  input: ProfileInput,
  email: string,
): Promise<Listener> {
  const now = new Date().toISOString();
  const listenerId = id ?? randomUUID();
  const saved = await store().update(listenerId, (current) => ({
    profile: {
      ...input,
      id: listenerId,
      createdAt: current?.profile.createdAt ?? now,
      updatedAt: now,
    },
    email,
    // The same address keeps its place; a new one starts waiting for a twin.
    alert: !email
      ? null
      : current?.email === email
        ? (current.alert ?? "waiting")
        : "waiting",
  }));
  return saved!;
}
/** Every browser and emailed link holding this listener stops working too. */
export function removeListener(id: string) {
  return store().remove(id);
}
/** Saves the address to write to, ready for one alert; blank removes it. */
export function setEmail(id: string, email: string) {
  return store().update(
    id,
    (current) =>
      current && { ...current, email, alert: email ? "waiting" : null },
  );
}

async function compare(source: Listener) {
  const [others, total] = await Promise.all([
    store().candidates(keysToSearch(source.profile), source.profile.id),
    store().count(),
  ]);
  const found = others
    .map((other) => ({
      other,
      match: matchProfiles(source.profile, other.profile),
    }))
    .sort(
      (a, b) =>
        b.match.score - a.match.score ||
        b.match.matched - a.match.matched ||
        a.match.profile.name.localeCompare(b.match.profile.name),
    );
  const search: TwinSearch = {
    twins: found
      .map(({ match }) => match)
      .filter((match) => match.isTwin)
      .slice(0, 5),
    // One agreeing fact, such as a shared star sign, is not worth showing.
    near: found
      .map(({ match }) => match)
      .filter((match) => !match.isTwin && match.matched >= 2)
      .slice(0, 12),
    listeners: Math.max(0, total - 1),
    alert:
      source.email && source.alert
        ? {
            email: source.email,
            state: source.alert === "queued" ? "waiting" : source.alert,
          }
        : null,
  };
  return {
    search,
    twins: found.filter(({ match }) => match.isTwin).map(({ other }) => other),
  };
}
/** Compares one listener with everyone who could be their twin. */
export async function searchTwins(source: Listener) {
  return (await compare(source)).search;
}

/** Changes a listener's alert from one state to another, unless something else got there first. */
async function moveAlert(id: string, from: AlertState, to: AlertState) {
  let moved = false;
  await store().update(id, (current) => {
    moved = !!current?.email && current.alert === from;
    return moved ? { ...current!, alert: to } : null;
  });
  return moved;
}
/**
 * The search for a listener who has just saved. The match is symmetric, so
 * anyone they now count as a twin has gained a twin as well; those still
 * waiting to hear are queued for their email.
 */
export async function searchAndQueue(source: Listener) {
  const { search, twins } = await compare(source);
  await Promise.all(
    twins
      .filter((twin) => twin.alert === "waiting")
      .map((twin) => moveAlert(twin.profile.id, "waiting", "queued")),
  );
  return search;
}

/**
 * Sends whatever is queued. Until email is set up the queue simply waits, and
 * drains on the first save after it is.
 */
export async function deliverAlerts() {
  const origin = linkOrigin();
  if (!emailReady() || !origin) return;
  for (const { profile, email } of await store().queued()) {
    // Claim before sending so two overlapping saves cannot email the same person twice.
    if (!(await moveAlert(profile.id, "queued", "sent"))) continue;
    // Anyone can type in any address, so cap what one address can be sent.
    if (!(await allow(`alert:${email}`, 2, 86_400))) {
      await moveAlert(profile.id, "sent", "queued");
      continue;
    }
    const token = await createLink(profile.id, "alert");
    const outcome = await sendEmail(
      twinAlertEmail(email, `${origin}/t/${token}`),
    );
    if (outcome === "sent") continue;
    await revokeLink(token);
    // A refused address will never work; anything else is worth another go.
    await moveAlert(
      profile.id,
      "sent",
      outcome === "refused" ? "failed" : "queued",
    );
    // If the mail server itself is in trouble, the rest can wait for the next save.
    if (outcome === "failed") break;
  }
}

/**
 * Emails a way back in to whoever left this address. Says nothing to the
 * caller about whether anyone did.
 */
export async function sendReturnLinks(email: string) {
  const origin = linkOrigin();
  if (!emailReady() || !origin) return;
  const found = await store().byEmail(email);
  if (!found.length || !(await allow(`return:${email}`, 3, 3600))) return;
  const links = await Promise.all(
    found.map(async ({ profile }) => ({
      url: `${origin}/t/${await createLink(profile.id, "return")}`,
      saved: profile.updatedAt,
    })),
  );
  await sendEmail(returnEmail(email, links));
}
