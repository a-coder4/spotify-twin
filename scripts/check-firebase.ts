/**
 * npm run firebase:check
 *
 * Confirms the Firebase key in .env.local works, by running every database
 * operation the site uses against your real project. It works in its own
 * "selfcheck-" collections and deletes what it wrote, so real answers are
 * never touched.
 */
import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { database, firestoreStore } from "../src/lib/firestore";
import type { Listener, Store } from "../src/lib/store";
import { emptyProfile } from "../src/lib/types";

loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });

const PREFIX = "selfcheck-";
const run = randomUUID().slice(0, 8);
type Details = { country: string; age: number; starSign: string };
const person = (name: string, own: Details, twin: Details): Listener => ({
  profile: {
    ...emptyProfile,
    ...own,
    name,
    twinClues: { ...emptyProfile.twinClues, ...twin },
    id: `check-${run}-${name}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  email: `${name}-${run}@example.com`,
  alert: "waiting",
});
function expect(label: string, passed: boolean) {
  if (!passed)
    throw new Error(`${label}: the database gave an unexpected answer.`);
  console.log(`  ok  ${label}`);
}

async function main() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT?.trim()) {
    console.error(
      "FIREBASE_SERVICE_ACCOUNT is not set. Add it to .env.local first (the README explains how).",
    );
    return 1;
  }
  // A Scorpio aged 30 in Canada and a Taurus aged 52 in Portugal, each told
  // about the other; a stranger; and a second Taurus stored the way listeners
  // were before the search index existed.
  const canada = { country: "Canada", age: 30, starSign: "Scorpio" };
  const portugal = { country: "Portugal", age: 52, starSign: "Taurus" };
  const a = person("a", canada, portugal);
  const b = person("b", portugal, { ...canada, age: 31 });
  const stranger = person(
    "c",
    { country: "Peru", age: 44, starSign: "Leo" },
    { country: "Japan", age: 19, starSign: "Aries" },
  );
  const older = person("d", portugal, canada);
  let store: Store;
  try {
    store = firestoreStore(PREFIX);
  } catch (error) {
    // The key could not even be read: say why, without a stack trace.
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
  const session = `check-${run}-session`;
  const limit = `check-${run}-limit`;
  const stored = database().collection(`${PREFIX}listeners`);
  console.log("Checking Firestore...");
  try {
    for (const listener of [a, b, stranger])
      await store.update(listener.profile.id, () => listener);
    await stored.doc(older.profile.id).set({
      profile: older.profile,
      selfKey: "taurus|52",
      twinKey: "scorpio|30",
      email: older.email,
      alert: null,
    });
    expect(
      "save and read back a listener",
      (await store.get(a.profile.id))?.profile.twinClues.starSign === "Taurus",
    );
    const lookUp = async () =>
      (await store.candidates(a.profile)).map((other) => other.profile.id);
    let found = await lookUp();
    expect(
      "look a twin up through the search index, and nobody else",
      found.includes(b.profile.id) &&
        !found.includes(a.profile.id) &&
        !found.includes(stranger.profile.id),
    );
    expect(
      "still find a listener saved before the search index",
      found.includes(older.profile.id),
    );
    await store.reindex(50);
    const refiled = (await stored.doc(older.profile.id).get()).data();
    found = await lookUp();
    expect(
      "file that listener in the search index",
      Array.isArray(refiled?.k) &&
        refiled.k.length > 0 &&
        !("selfKey" in refiled) &&
        found.includes(older.profile.id) &&
        found.includes(b.profile.id),
    );
    await store.update(b.profile.id, (current) => ({
      ...current!,
      contacts: { [a.profile.id]: true },
    }));
    expect(
      "find who holds a contact choice about a listener",
      (await store.contactsAbout(a.profile.id)).join() === b.profile.id &&
        (await store.contactsAbout(stranger.profile.id)).length === 0,
    );
    expect("count listeners", (await store.count()) >= 2);
    expect(
      "find a listener by email",
      (await store.byEmail(a.email))[0]?.profile.id === a.profile.id,
    );
    await store.update(a.profile.id, (current) => ({
      ...current!,
      alert: "queued",
    }));
    expect(
      "queue an alert",
      (await store.queued()).some((other) => other.profile.id === a.profile.id),
    );
    const expiresAt = Date.now() + 60_000;
    await store.putSession(session, {
      listenerId: a.profile.id,
      kind: "device",
      expiresAt,
    });
    expect(
      "save a session",
      (await store.session(session))?.expiresAt === expiresAt,
    );
    expect(
      "enforce a request limit",
      (await store.hit(limit, 2, 60)) &&
        (await store.hit(limit, 2, 60)) &&
        !(await store.hit(limit, 2, 60)),
    );
    await store.release(limit);
    expect(
      "give back a counted attempt",
      (await store.hit(limit, 2, 60)) && !(await store.hit(limit, 2, 60)),
    );
    expect(
      "refuse deletion after the saved email changes",
      !(await store.remove(a.profile.id, "wrong@example.invalid")) &&
        !!(await store.get(a.profile.id)),
    );
    await store.remove(a.profile.id, a.email);
    expect(
      "delete a listener and their sessions",
      (await store.get(a.profile.id)) === null &&
        (await store.session(session)) === null,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\nFirestore check failed: ${message}`);
    if (/NOT_FOUND|does not exist/i.test(message))
      console.error(
        "The project has no Firestore database yet. In the Firebase console open Build > Firestore Database and press Create database.",
      );
    else if (
      /PERMISSION_DENIED|UNAUTHENTICATED|invalid_grant|invalid authentication/i.test(
        message,
      )
    )
      console.error(
        "The key was refused. Generate a fresh one under Project settings > Service accounts, and paste the whole file.",
      );
    return 1;
  } finally {
    // Whatever happened, leave nothing behind.
    await Promise.allSettled([
      ...[a, b, stranger, older].map((listener) =>
        store.remove(listener.profile.id),
      ),
      store.dropSession(session),
      database().collection(`${PREFIX}rateLimits`).doc(limit).delete(),
    ]);
  }
  console.log(
    "\nFirestore is set up correctly. The site will keep its answers there.",
  );
  return 0;
}
main().then((code) => process.exit(code));
