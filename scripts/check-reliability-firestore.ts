/** Isolated real-Firestore regression check. Never reads or emails real listeners. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { database, firestoreStore } from "../src/lib/firestore";
import { emptyProfile } from "../src/lib/types";
import type { Listener } from "../src/lib/store";

loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });
async function main() {
  const prefix = `selfcheck-${randomUUID().slice(0, 8)}-`;
  const db = database(),
    store = firestoreStore(prefix);
  const collection = db.collection(`${prefix}listeners`);
  const ids = Array.from(
    { length: 251 },
    (_, index) => `listener-${String(index).padStart(3, "0")}`,
  );
  const seed: Listener = {
    profile: {
      ...emptyProfile,
      id: "",
      name: "Database test",
      country: "Canada",
      age: 30,
      starSign: "Virgo",
      createdAt: "",
      updatedAt: "",
    },
    email: "",
    alert: null,
  };
  // Someone whose card describes every one of them, and one of them it does not.
  const searcher = {
    ...seed.profile,
    id: "searcher",
    country: "Portugal",
    twinClues: {
      ...emptyProfile.twinClues,
      country: "Canada",
      age: 30,
      starSign: "Virgo",
    },
  };
  const stranger = "listener-stranger";
  try {
    // Stored the way listeners were before the search index existed.
    const writer = db.bulkWriter();
    for (const id of ids)
      writer.set(collection.doc(id), {
        ...seed,
        profile: { ...seed.profile, id },
        selfKey: "virgo|30",
        twinKey: "",
      });
    await writer.close();
    await store.update(stranger, () => ({
      ...seed,
      profile: { ...seed.profile, id: stranger, age: 55, starSign: "Leo" },
    }));
    let found = await store.candidates(searcher);
    assert.equal(found.length, 251);
    assert.ok(found.some((listener) => listener.profile.id === ids[250]));
    console.log(
      "PASS: all 251 listeners from before the search index, including the second page",
    );
    assert.equal(await store.reindex(1000), 251);
    assert.equal(await store.reindex(1000), 0);
    const filed = (await collection.doc(ids[250]).get()).data()!;
    assert.ok(filed.k.length > 0 && !("selfKey" in filed));
    found = await store.candidates(searcher);
    assert.equal(found.length, 251);
    assert.ok(found.every((listener) => listener.profile.id !== stranger));
    assert.equal(found[0].profile.starSign, "Virgo");
    console.log(
      "PASS: once filed, the search index returns the same 251 and nobody else",
    );
    const id = ids[0];
    await store.update(id, (current) => ({
      ...current!,
      email: "test@example.invalid",
      verifiedEmail: "test@example.invalid",
      contacts: { another: true },
      mail: {
        return: {
          id: randomUUID(),
          state: "sending",
          attempts: 1,
          availableAt: 0,
          leaseUntil: Date.now() - 1,
          leaseId: "expired",
        },
      },
    }));
    const due = await store.queued();
    assert.equal(due.length, 1);
    assert.equal(due[0].profile.id, id);
    assert.equal(due[0].verifiedEmail, "test@example.invalid");
    assert.equal(due[0].contacts?.another, true);
    console.log(
      "PASS: indexed outbox query recovers expired claims and preserves consent",
    );
    const claims = await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        store.update(id, (current) =>
          current?.mail?.return?.leaseId === "expired"
            ? {
                ...current,
                mail: {
                  return: {
                    ...current.mail.return,
                    leaseId: `worker-${index}`,
                    leaseUntil: Date.now() + 60_000,
                  },
                },
              }
            : null,
        ),
      ),
    );
    assert.equal(claims.filter(Boolean).length, 1);
    assert.equal((await store.queued()).length, 0);
    console.log(
      "PASS: Firestore transactions allow exactly one worker to claim a job",
    );
  } finally {
    const cleanup = db.bulkWriter();
    for (const id of [...ids, stranger]) cleanup.delete(collection.doc(id));
    await cleanup.close();
    assert.equal(await store.count(), 0);
    console.log("Cleaned up all isolated test documents.");
  }
}
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
