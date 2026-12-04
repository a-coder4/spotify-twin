import {
  QUEUE_BATCH,
  SAME_EMAIL_CAP,
  firestoreConfigured,
  firestoreStore,
} from "./firestore";
import { indexed } from "./search-index";
import type { Profile } from "./types";

/**
 * `null` without an email, then: waiting (no twin yet) → queued (a twin joined,
 * message not delivered yet) → sent, or failed if the address refused it.
 */
export type AlertState = "waiting" | "queued" | "sent" | "failed" | null;
export type MailKind = "alert" | "contact" | "return" | "remove";
export interface MailTask {
  id: string;
  state: "queued" | "sending" | "failed";
  attempts: number;
  availableAt: number;
  leaseUntil: number;
  leaseId: string;
}
/** One submitted form, with the private parts that never appear in a match. */
export interface Listener {
  profile: Profile;
  /** Blank if they left none. */
  email: string;
  alert: AlertState;
  verifiedEmail?: string;
  /** Each entry is this listener's consent, never the other person's. */
  contacts?: Record<string, boolean>;
  mail?: Partial<Record<MailKind, MailTask>>;
}
/**
 * `device` is a browser cookie. `alert`/`return` grant access after an emailed
 * verification or connection link. `remove` authorizes confirmed deletion only.
 */
export interface Session {
  listenerId: string;
  kind: "device" | "alert" | "return" | "remove";
  expiresAt: number;
  /** Links are invalid after the email address changes. */
  email?: string;
}
/** Everything the site keeps. Firestore when deployed; this process's memory otherwise. */
export interface Store {
  get(id: string): Promise<Listener | null>;
  /**
   * Reads a listener, passes it to `change` and saves what comes back, as one
   * step that no other request can cut into. `change` may run more than once.
   * Returning null leaves everything as it was.
   */
  update(
    id: string,
    change: (current: Listener | null) => Listener | null,
  ): Promise<Listener | null>;
  /** Deletes the listener and every session and link that opens their answers. */
  remove(id: string, expectedEmail?: string): Promise<boolean>;
  /**
   * Everyone who could be this listener's possible twin or close fit, looked up
   * through the search index: never fewer, sometimes a few more. They come
   * without their outbox (`mail`), so never save one of them back.
   */
  candidates(profile: Profile): Promise<Listener[]>;
  /** The ids of listeners holding a contact choice about `id`. */
  contactsAbout(id: string): Promise<string[]>;
  /** How many listeners there are. Firestore may answer from up to a minute ago. */
  count(): Promise<number>;
  /**
   * Files up to `limit` listeners saved before the search index existed, and
   * says how many it did. Until then a search reads them all the old way.
   */
  reindex(limit: number): Promise<number>;
  byEmail(email: string): Promise<Listener[]>;
  /** Listeners whose alert is waiting to be delivered. */
  queued(): Promise<Listener[]>;
  session(tokenHash: string): Promise<Session | null>;
  putSession(tokenHash: string, session: Session): Promise<void>;
  dropSession(tokenHash: string): Promise<void>;
  /** Counts one attempt against `key`; false once `limit` is used up for the window. */
  hit(key: string, limit: number, seconds: number): Promise<boolean>;
  /** Gives one attempt back, for something that was counted but never happened. */
  release(key: string): Promise<void>;
}

function memoryStore(): Store {
  const listeners = new Map<string, Listener>();
  const sessions = new Map<string, Session>();
  const limits = new Map<string, { count: number; resetsAt: number }>();
  // Hand out copies, as a database would: nothing a caller does to one changes what is saved.
  const copies = (found: Listener[]) =>
    found.map((listener) => structuredClone(listener));
  const all = () => [...listeners.values()];
  return {
    async get(id) {
      const found = listeners.get(id);
      return found ? structuredClone(found) : null;
    },
    async update(id, change) {
      const current = listeners.get(id);
      const next = change(current ? structuredClone(current) : null);
      if (next) listeners.set(id, structuredClone(next));
      return next;
    },
    async remove(id, expectedEmail) {
      if (
        expectedEmail !== undefined &&
        listeners.get(id)?.email !== expectedEmail
      )
        return false;
      listeners.delete(id);
      for (const [hash, session] of sessions)
        if (session.listenerId === id) sessions.delete(hash);
      return true;
    },
    async candidates(profile) {
      // The same lookup Firestore does, so tests here exercise the index too.
      return copies(
        all().filter(
          (listener) =>
            listener.profile.id !== profile.id &&
            indexed(profile, listener.profile),
        ),
      );
    },
    async contactsAbout(id) {
      return all()
        .filter((listener) => id in (listener.contacts ?? {}))
        .map((listener) => listener.profile.id);
    },
    async count() {
      return listeners.size;
    },
    async reindex() {
      return 0;
    },
    async byEmail(email) {
      return copies(
        all()
          .filter((listener) => listener.email === email)
          .slice(0, SAME_EMAIL_CAP),
      );
    },
    async queued() {
      return copies(
        all()
          .filter((listener) => mailDueAt(listener) <= Date.now())
          .sort((a, b) => mailDueAt(a) - mailDueAt(b))
          .slice(0, QUEUE_BATCH),
      );
    },
    async session(tokenHash) {
      return sessions.get(tokenHash) ?? null;
    },
    async putSession(tokenHash, session) {
      sessions.set(tokenHash, session);
    },
    async dropSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async hit(key, limit, seconds) {
      const now = Date.now();
      const current = limits.get(key);
      if (!current || current.resetsAt < now) {
        limits.set(key, { count: 1, resetsAt: now + seconds * 1000 });
        return true;
      }
      if (current.count >= limit) return false;
      current.count++;
      return true;
    },
    async release(key) {
      const current = limits.get(key);
      if (current && current.count > 0) current.count--;
    },
  };
}

/** Persisted as a single indexed value in Firestore, including expiring leases. */
export function mailDueAt(listener: Listener) {
  const times = Object.values(listener.mail ?? {})
    .filter((task) => task.state !== "failed")
    .map((task) =>
      task.state === "sending" ? task.leaseUntil : task.availableAt,
    );
  if (listener.alert === "queued" && !listener.mail?.alert) times.push(0);
  return times.length ? Math.min(...times) : Number.MAX_SAFE_INTEGER;
}

type StoreGlobal = typeof globalThis & { twinStore?: Store };
/**
 * Kept on `globalThis` so every route, and every reload while developing,
 * shares one store.
 */
export function store(): Store {
  const cache = globalThis as StoreGlobal;
  if (cache.twinStore) return cache.twinStore;
  if (firestoreConfigured()) return (cache.twinStore = firestoreStore());
  // Memory is wiped by every restart and is not shared between server
  // instances, so a deployed site must never fall back to it quietly.
  if (process.env.NODE_ENV === "production")
    throw new Error(
      "No database is configured. Set FIREBASE_SERVICE_ACCOUNT to your Firebase service account key (see README).",
    );
  console.warn(
    "spotifindmytwin: FIREBASE_SERVICE_ACCOUNT is not set, so answers are kept in memory and are lost when this server stops.",
  );
  return (cache.twinStore = memoryStore());
}
