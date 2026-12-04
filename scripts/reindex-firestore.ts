/**
 * npm run firebase:reindex
 *
 * Files every saved listener in the search index the current way. The site
 * does this by itself, a few listeners at a time after each request, so this
 * is only for doing it at once: after deploying a version that changes the
 * index (INDEX_VERSION in src/lib/search-index.ts), or to be sure none are left.
 *
 * Nobody's answers change: each listener is saved again exactly as they are.
 */
import { loadEnvConfig } from "@next/env";
import { FieldPath } from "firebase-admin/firestore";
import { database, firestoreStore } from "../src/lib/firestore";
import { INDEX_VERSION } from "../src/lib/search-index";

loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });

const PAGE = 250;
const AT_ONCE = 20;

async function main() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT?.trim()) {
    console.error(
      "FIREBASE_SERVICE_ACCOUNT is not set. Add it to .env.local first (the README explains how).",
    );
    return 1;
  }
  const store = firestoreStore();
  // Only the two fields that say how a listener is filed, not their answers.
  const everyone = database()
    .collection("listeners")
    .orderBy(FieldPath.documentId())
    .select("kv", "selfKey");
  let seen = 0;
  let filed = 0;
  let page = await everyone.limit(PAGE).get();
  while (page.size) {
    seen += page.size;
    const stale = page.docs.filter(
      (doc) =>
        doc.get("kv") !== INDEX_VERSION || doc.get("selfKey") !== undefined,
    );
    for (let from = 0; from < stale.length; from += AT_ONCE)
      await Promise.all(
        stale
          .slice(from, from + AT_ONCE)
          .map((doc) => store.update(doc.id, (current) => current)),
      );
    filed += stale.length;
    if (page.size < PAGE) break;
    page = await everyone
      .startAfter(page.docs[page.size - 1])
      .limit(PAGE)
      .get();
  }
  console.log(
    `${seen} ${seen === 1 ? "listener" : "listeners"} checked, ${filed} filed again. The search index is up to date.`,
  );
  return 0;
}
main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(
      `Reindexing stopped: ${error instanceof Error ? error.message : String(error)}. It is safe to run again.`,
    );
    process.exit(1);
  },
);
