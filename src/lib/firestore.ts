import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  Timestamp,
  getFirestore,
  initializeFirestore,
  type DocumentData,
  type Firestore,
  type QuerySnapshot,
} from "firebase-admin/firestore";
import { keysOf } from "./matching";
import type { Listener, Session, Store } from "./store";
import { emptyProfile, emptyTwinClues } from "./types";

/** Most listeners one search will read for each of its two lookups. */
export const SEARCH_CAP = 150;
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
 * - `listeners/{id}`: the answers, the private email, and the two keys searches use.
 * - `sessions/{hash of a cookie or link token}`: who it signs in, until when.
 * - `rateLimits/{hash}`: a counter and when it resets.
 *
 * Every query filters on a single field, so no composite index is needed.
 */
function toDocument(listener: Listener) {
  const keys = keysOf(listener.profile);
  return {
    profile: listener.profile,
    selfKey: keys.self,
    twinKey: keys.twin,
    email: listener.email,
    alert: listener.alert,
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
  };
}
const listenersIn = (found: QuerySnapshot) =>
  found.docs
    .map((doc) => toListener(doc.data()))
    .filter((listener) => listener !== null);

/** `prefix` keeps the self-check (npm run firebase:check) out of the real collections. */
export function firestoreStore(prefix = ""): Store {
  const db = database();
  const listeners = db.collection(`${prefix}listeners`);
  const sessions = db.collection(`${prefix}sessions`);
  const limits = db.collection(`${prefix}rateLimits`);
  return {
    async get(id) {
      return toListener((await listeners.doc(id).get()).data());
    },
    update(id, change) {
      return db.runTransaction(async (transaction) => {
        const doc = listeners.doc(id);
        const next = change(toListener((await transaction.get(doc)).data()));
        if (next) transaction.set(doc, toDocument(next));
        return next;
      });
    },
    async remove(id) {
      const held = await sessions.where("listenerId", "==", id).get();
      const batch = db.batch();
      for (const session of held.docs) batch.delete(session.ref);
      batch.delete(listeners.doc(id));
      await batch.commit();
    },
    async candidates(keys, except) {
      const filed = (field: "selfKey" | "twinKey", wanted: string[]) =>
        wanted.length
          ? listeners.where(field, "in", wanted).limit(SEARCH_CAP).get()
          : null;
      const found = new Map<string, Listener>();
      for (const result of await Promise.all([
        filed("selfKey", keys.self),
        filed("twinKey", keys.twin),
      ]))
        for (const listener of result ? listenersIn(result) : [])
          if (listener.profile.id !== except)
            found.set(listener.profile.id, listener);
      return [...found.values()];
    },
    async count() {
      return (await listeners.count().get()).data().count;
    },
    async byEmail(email) {
      return listenersIn(
        await listeners.where("email", "==", email).limit(SAME_EMAIL_CAP).get(),
      );
    },
    async queued() {
      return listenersIn(
        await listeners.where("alert", "==", "queued").limit(QUEUE_BATCH).get(),
      );
    },
    async session(tokenHash) {
      const data = (await sessions.doc(tokenHash).get()).data();
      return data
        ? {
            listenerId: data.listenerId,
            kind: data.kind,
            expiresAt: (data.expiresAt as Timestamp).toMillis(),
          }
        : null;
    },
    async putSession(tokenHash, session: Session) {
      // A real timestamp, so a Firestore TTL policy can clear out expired ones.
      await sessions.doc(tokenHash).set({
        listenerId: session.listenerId,
        kind: session.kind,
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
  };
}
