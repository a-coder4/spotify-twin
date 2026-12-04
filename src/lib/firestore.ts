import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  Timestamp,
  FieldPath,
  getFirestore,
  initializeFirestore,
  type DocumentData,
  type Firestore,
  type QuerySnapshot,
  type Query,
} from "firebase-admin/firestore";
import { INDEX_VERSION, indexTokens, searchTokens } from "./search-index";
import { mailDueAt, type Listener, type Session, type Store } from "./store";
import { emptyProfile, emptyTwinClues } from "./types";

/** Page size, never a limit on who can be found. */
const SEARCH_PAGE = 250;
/** Most keys Firestore accepts in one "contains any of these" query. */
const KEYS_PER_QUERY = 30;
/** All a search needs of a candidate: not their search keys, nor their outbox. */
const CANDIDATE_FIELDS = [
  "profile",
  "email",
  "alert",
  "verifiedEmail",
  "contacts",
];
/**
 * How long a server trusts that nothing is left from before the search index,
 * and how old its count of listeners may be. The emulator's tests want both exact.
 */
const REMEMBER = process.env.FIRESTORE_EMULATOR_HOST ? 0 : 60_000;
/** Most sets of answers one email address is sent links to. */
export const SAME_EMAIL_CAP = 3;
/** Most alerts delivered after any one save. */
export const QUEUE_BATCH = 20;

const APP = "spotifindmytwin";

/**
 * The service account key Firebase gives you, pasted whole into
 * FIREBASE_SERVICE_ACCOUNT, either as the JSON itself or base64-encoded.
 */
function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const key = JSON.parse(
      raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"),
    );
    if (key.project_id && key.client_email && key.private_key)
      return {
        projectId: String(key.project_id),
        clientEmail: String(key.client_email),
        // Some hosts hand the key back with its line breaks still escaped.
        privateKey: String(key.private_key).replace(/\\n/g, "\n"),
      };
  } catch {
    /* Reported below, without echoing any of the key. */
  }
  throw new Error(
    "FIREBASE_SERVICE_ACCOUNT is not a service account key. Paste the whole JSON file Firebase gave you, or that file base64-encoded.",
  );
}
/** True with a real project's key, or when pointed at the local Firestore emulator. */
export function firestoreConfigured() {
  return (
    !!process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ||
    !!process.env.FIRESTORE_EMULATOR_HOST
  );
}

type FirestoreGlobal = typeof globalThis & { twinFirestore?: Firestore };
export function database() {
  const cache = globalThis as FirestoreGlobal;
  if (cache.twinFirestore) return cache.twinFirestore;
  const existing = getApps().find((app) => app.name === APP);
  if (existing) return (cache.twinFirestore = getFirestore(existing));
  const account = serviceAccount();
  const app = initializeApp(
    account
      ? { credential: cert(account), projectId: account.projectId }
      : // The emulator needs no key, only a project name to file things under.
        { projectId: process.env.GCLOUD_PROJECT || "demo-spotifindmytwin" },
    APP,
  );
  // Plain HTTPS requests start much faster on a serverless host than the
  // default streaming connection, which each new instance would have to open.
  // The local emulator is spoken to the default way.
  return (cache.twinFirestore = initializeFirestore(app, {
    preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
  }));
}

/**
 * Three collections, readable and writable only by this server (the security
 * rules in firestore.rules refuse everyone else):
 *
 * - `listeners/{id}`: the answers, the private email, and the keys searches use.
 * - `sessions/{hash of a cookie or link token}`: who it signs in, until when.
 * - `rateLimits/{hash}`: a counter and when it resets.
 *
 * Every query filters on a single field, so no composite index is needed.
 */
function toDocument(listener: Listener) {
  return {
    profile: listener.profile,
    // The search index (search-index.ts). Listeners saved before it existed
    // carry `selfKey` instead, which is how `unfiled` below finds them.
    k: indexTokens(listener.profile),
    kv: INDEX_VERSION,
    email: listener.email,
    alert: listener.alert,
    verifiedEmail: listener.verifiedEmail ?? "",
    contacts: listener.contacts ?? {},
    mail: listener.mail ?? {},
    mailDueAt: mailDueAt(listener),
  };
}
/** Answers saved before a field existed read back with that field empty. */
function toListener(data: DocumentData | undefined): Listener | null {
  if (!data?.profile) return null;
  return {
    profile: {
      ...emptyProfile,
      ...data.profile,
      twinClues: { ...emptyTwinClues, ...data.profile.twinClues },
    },
    email: data.email || "",
    alert: data.alert ?? null,
    verifiedEmail: data.verifiedEmail || "",
    contacts: data.contacts ?? {},
    mail: data.mail ?? {},
  };
}
const listenersIn = (found: QuerySnapshot) =>
  found.docs
    .map((doc) => toListener(doc.data()))
    .filter((listener) => listener !== null);

/** Everything an ordered query matches, a page at a time. */
async function allPages(ordered: Query): Promise<Listener[]> {
  let page = await ordered.limit(SEARCH_PAGE).get();
  const result: Listener[] = [];
  while (page.size) {
    result.push(...listenersIn(page));
    if (page.size < SEARCH_PAGE) break;
    page = await ordered
      .startAfter(page.docs[page.size - 1])
      .limit(SEARCH_PAGE)
      .get();
  }
  return result;
}

/** `prefix` keeps the self-check (npm run firebase:check) out of the real collections. */
export function firestoreStore(prefix = ""): Store {
  const db = database();
  const listeners = db.collection(`${prefix}listeners`);
  const sessions = db.collection(`${prefix}sessions`);
  const limits = db.collection(`${prefix}rateLimits`);
  let filedUntil = 0;
  let counted: { listeners: number; at: number } | null = null;
  /**
   * Listeners saved before the search index existed, whom no key can find.
   * Sorting by a field only they have returns exactly them, in full. Once
   * `reindex` has been through them this is empty, and is then asked only
   * once a minute, in case an older deployment is still saving.
   */
  async function unfiled() {
    if (Date.now() < filedUntil) return [];
    const found = await allPages(listeners.orderBy("selfKey"));
    if (!found.length) filedUntil = Date.now() + REMEMBER;
    return found;
  }
  function save(
    id: string,
    change: (current: Listener | null) => Listener | null,
  ) {
    return db.runTransaction(async (transaction) => {
      const doc = listeners.doc(id);
      const current = toListener((await transaction.get(doc)).data());
      const next = change(current);
      if (next) transaction.set(doc, toDocument(next));
      return { next, added: !current && !!next };
    });
  }
  return {
    async get(id) {
      return toListener((await listeners.doc(id).get()).data());
    },
    async update(id, change) {
      const { next, added } = await save(id, change);
      if (added && counted) counted.listeners++;
      return next;
    },
    async remove(id, expectedEmail) {
      const removed = await db.runTransaction(async (transaction) => {
        const doc = listeners.doc(id);
        const current = (await transaction.get(doc)).data();
        if (expectedEmail !== undefined && current?.email !== expectedEmail)
          return null;
        transaction.delete(doc);
        return { existed: !!current };
      });
      if (!removed) return false;
      if (removed.existed && counted) counted.listeners--;
      const held = await sessions.where("listenerId", "==", id).get();
      const batch = db.bulkWriter();
      for (const session of held.docs) batch.delete(session.ref);
      await batch.close();
      return true;
    },
    async candidates(profile) {
      const keys = searchTokens(profile);
      const queries: Promise<QuerySnapshot>[] = [];
      for (let from = 0; from < keys.length; from += KEYS_PER_QUERY)
        queries.push(
          listeners
            .where(
              "k",
              "array-contains-any",
              keys.slice(from, from + KEYS_PER_QUERY),
            )
            .select(...CANDIDATE_FIELDS)
            .get(),
        );
      const [filed, old] = await Promise.all([Promise.all(queries), unfiled()]);
      const found = new Map<string, Listener>();
      for (const listener of [...filed.flatMap(listenersIn), ...old])
        if (listener.profile.id !== profile.id)
          found.set(listener.profile.id, listener);
      return [...found.values()];
    },
    async contactsAbout(id) {
      // A choice is stored as contacts.{their id}: true or false.
      const found = await listeners
        .where(new FieldPath("contacts", id), "in", [true, false])
        .select()
        .get();
      return found.docs.map((doc) => doc.id);
    },
    async count() {
      if (counted && Date.now() - counted.at < REMEMBER)
        return counted.listeners;
      const total = (await listeners.count().get()).data().count;
      counted = { listeners: total, at: Date.now() };
      return total;
    },
    async reindex(limit) {
      const old = (await unfiled()).slice(0, limit);
      // Saving a listener again, unchanged, stores them the current way.
      await Promise.all(
        old.map((listener) => save(listener.profile.id, (current) => current)),
      );
      return old.length;
    },
    async byEmail(email) {
      return listenersIn(
        await listeners.where("email", "==", email).limit(SAME_EMAIL_CAP).get(),
      );
    },
    async queued() {
      const [due, old] = await Promise.all([
        listeners
          .where("mailDueAt", "<=", Date.now())
          .orderBy("mailDueAt")
          .limit(QUEUE_BATCH)
          .get(),
        // Answers from before `mailDueAt` was stored are not in that query.
        unfiled(),
      ]);
      const found = new Map(
        listenersIn(due).map((listener) => [listener.profile.id, listener]),
      );
      for (const listener of old)
        if (listener.alert === "queued" && !listener.mail?.alert)
          found.set(listener.profile.id, listener);
      return [...found.values()]
        .sort((a, b) => mailDueAt(a) - mailDueAt(b))
        .slice(0, QUEUE_BATCH);
    },
    async session(tokenHash) {
      const data = (await sessions.doc(tokenHash).get()).data();
      return data
        ? {
            listenerId: data.listenerId,
            kind: data.kind,
            expiresAt: (data.expiresAt as Timestamp).toMillis(),
            email: data.email || "",
          }
        : null;
    },
    async putSession(tokenHash, session: Session) {
      // A real timestamp, so a Firestore TTL policy can clear out expired ones.
      await sessions.doc(tokenHash).set({
        listenerId: session.listenerId,
        kind: session.kind,
        email: session.email ?? "",
        expiresAt: Timestamp.fromMillis(session.expiresAt),
      });
    },
    async dropSession(tokenHash) {
      await sessions.doc(tokenHash).delete();
    },
    hit(key, limit, seconds) {
      return db.runTransaction(async (transaction) => {
        const doc = limits.doc(key);
        const data = (await transaction.get(doc)).data();
        const now = Date.now();
        if (!data || (data.resetsAt as Timestamp).toMillis() < now) {
          transaction.set(doc, {
            count: 1,
            resetsAt: Timestamp.fromMillis(now + seconds * 1000),
          });
          return true;
        }
        if (data.count >= limit) return false;
        transaction.update(doc, { count: data.count + 1 });
        return true;
      });
    },
    release(key) {
      return db.runTransaction(async (transaction) => {
        const doc = limits.doc(key);
        const data = (await transaction.get(doc)).data();
        if (data && data.count > 0)
          transaction.update(doc, { count: data.count - 1 });
      });
    },
  };
}
