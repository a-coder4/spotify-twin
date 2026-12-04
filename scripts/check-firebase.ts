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
import { keysToSearch } from "../src/lib/matching";
import type { Listener, Store } from "../src/lib/store";
import { emptyProfile } from "../src/lib/types";

loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });

const PREFIX = "selfcheck-";
const run = randomUUID().slice(0, 8);
const person = (
  name: string,
  own: { age: number; starSign: string },
  twin: { age: number; starSign: string },
): Listener => ({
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
  // Scorpio aged 30 and Taurus aged 52, each told about the other.
  const a = person(
    "a",
    { age: 30, starSign: "Scorpio" },
    { age: 52, starSign: "Taurus" },
  );
  const b = person(
    "b",
    { age: 52, starSign: "Taurus" },
    { age: 31, starSign: "Scorpio" },
  );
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
  console.log("Checking Firestore...");
  try {
    for (const listener of [a, b])
      await store.update(listener.profile.id, () => listener);
    expect(
      "save and read back a listener",
      (await store.get(a.profile.id))?.profile.twinClues.starSign === "Taurus",
    );
    const found = await store.candidates(keysToSearch(a.profile), a.profile.id);
    expect(
      "find a listener by their twin's star sign and age",
      found.some((other) => other.profile.id === b.profile.id) &&
        !found.some((other) => other.profile.id === a.profile.id),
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
      store.remove(a.profile.id),
      store.remove(b.profile.id),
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
