import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { saveListener, searchTwins } from "../src/lib/listeners";
import { matchProfiles } from "../src/lib/matching";
import { indexTokens, indexed, searchTokens } from "../src/lib/search-index";
import { store } from "../src/lib/store";
import { emptyProfile, type Profile } from "../src/lib/types";

// The in-memory store looks listeners up through the same index Firestore does.
delete process.env.FIREBASE_SERVICE_ACCOUNT;
delete process.env.FIRESTORE_EMULATOR_HOST;

const make = (id: string = randomUUID()): Profile => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
  id,
  name: id,
  createdAt: "",
  updatedAt: "",
});
/** The same numbers every run, so a failure can be repeated. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
type Pools = Record<
  | "city"
  | "country"
  | "age"
  | "starSign"
  | "listeningTime"
  | "joinedYear"
  | "joinedMonth",
  readonly unknown[]
>;
/** Listeners drawn from few enough values that plenty of them line up. */
function crowd(size: number, pools: Pools, seed: number) {
  const roll = dice(seed);
  const pick = (values: readonly unknown[]) =>
    values[Math.floor(roll() * values.length)];
  const details = () =>
    Object.fromEntries(
      Object.entries(pools).map(([key, values]) => [key, pick(values)]),
    );
  return Array.from({ length: size }, (_, index) => {
    const person = make(`p${index}`);
    Object.assign(person, details());
    Object.assign(person.twinClues, details());
    return person;
  });
}
/** Every pair, both ways round: what matching says against what the index would look up. */
function survey(people: Profile[]) {
  const held = people.map((person) => new Set(indexTokens(person)));
  const asked = people.map((person) => searchTokens(person));
  const seen = { pairs: 0, twins: 0, closeFits: 0, lookedUp: 0 };
  for (const [a, source] of people.entries())
    for (const [b, candidate] of people.entries()) {
      if (a === b) continue;
      const match = matchProfiles(source, candidate);
      const found = asked[a].some((key) => held[b].has(key));
      seen.pairs++;
      if (found) seen.lookedUp++;
      if (match.isTwin) seen.twins++;
      if (match.closeFit) seen.closeFits++;
      assert.ok(
        !match.isTwin || match.closeFit,
        "a twin is always a close fit",
      );
      assert.equal(
        match.closeFit,
        matchProfiles(candidate, source).closeFit,
        "a close fit is one from both sides",
      );
      if (match.closeFit && !found)
        assert.fail(
          `the index misses ${match.isTwin ? "a possible twin" : "a close fit"}: ${JSON.stringify({ source, candidate })}`,
        );
    }
  return seen;
}

test("the index looks up every possible twin and every close fit", () => {
  const seen = survey(
    crowd(
      420,
      {
        city: ["", "Lisbon", " LISBON ", "Porto", "Toronto", "São Paulo"],
        country: ["", "Canada", "Portugal", "UK", "United Kingdom", "Peru"],
        age: [null, 24, 25, 26, 27, 40],
        starSign: ["", "Virgo", "virgo", "Leo"],
        listeningTime: ["", "evening", "night"],
        joinedYear: [null, 2012, 2014],
        joinedMonth: [null, 3, 11],
      },
      2026,
    ),
  );
  // Enough of each to mean something, out of 175,980 pairs.
  assert.ok(seen.twins > 300, `only ${seen.twins} twins`);
  assert.ok(seen.closeFits > seen.twins + 300, `${seen.closeFits} close fits`);
  // And it looks up little else: nearly every lookup is someone worth showing.
  assert.ok(
    seen.lookedUp < seen.closeFits * 1.2,
    `${seen.lookedUp} lookups for ${seen.closeFits} close fits`,
  );
  assert.ok(seen.lookedUp < seen.pairs / 10);
});

test("answers stored in older or odder shapes are still looked up", () => {
  // Numbers as text, half years, a year that is blank rather than missing,
  // and places that are nothing but punctuation: whatever matching accepts.
  const seen = survey(
    crowd(
      260,
      {
        city: ["", "!!!", "???", "Lisbon", "lisbon."],
        country: ["", "!!!", "Canada", "Portugal", "portugal", "UK"],
        age: [null, "27", 27.5, 28, 26.4, 26, "old"],
        starSign: ["", "Virgo", "VIRGO ", "Leo"],
        listeningTime: ["", "evening", "Evening"],
        joinedYear: [null, "", 2012, "2012"],
        joinedMonth: [null, 3, "3", 11],
      },
      7,
    ),
  );
  assert.ok(seen.closeFits > 200, `${seen.closeFits} close fits`);
});

test("a join month counts with its year, or with no year on either side", () => {
  const pair = (year: number | null) => {
    const a = make(),
      b = make();
    a.country = "Canada";
    Object.assign(a.twinClues, {
      country: "Chile",
      age: 40,
      joinedYear: year,
      joinedMonth: 11,
    });
    Object.assign(b, {
      country: "Chile",
      age: 40,
      joinedYear: year,
      joinedMonth: 11,
    });
    return [a, b];
  };
  for (const year of [2014, null]) {
    const [a, b] = pair(year);
    assert.equal(matchProfiles(a, b).closeFit, true);
    assert.equal(indexed(a, b), true);
    assert.equal(indexed(b, a), true);
  }
  // The same month of another year agrees on country and age alone.
  const [a, b] = pair(2014);
  b.joinedYear = 2019;
  assert.equal(matchProfiles(a, b).closeFit, false);
  assert.equal(indexed(a, b), false);
});

test("nobody is filed, or searched for, who cannot be a twin yet", () => {
  const full = make();
  Object.assign(full, {
    city: "Toronto",
    country: "Canada",
    age: 27,
    starSign: "Virgo",
    listeningTime: "evening",
    joinedYear: 2012,
    joinedMonth: 5,
  });
  Object.assign(full.twinClues, {
    city: "Lisbon",
    country: "Portugal",
    age: 24,
    starSign: "Gemini",
    listeningTime: "night",
    joinedYear: 2015,
    joinedMonth: 9,
  });
  // Small enough to store with every listener, and to ask for in a few queries.
  const stored = indexTokens(full);
  assert.equal(new Set(stored).size, stored.length);
  assert.ok(stored.length <= 53, `${stored.length} keys stored`);
  assert.ok(searchTokens(full).length <= 90, `${searchTokens(full).length}`);
  const cardless = { ...full, twinClues: { ...emptyProfile.twinClues } };
  assert.ok(indexTokens(cardless).length <= 53);
  assert.ok(
    searchTokens({ ...full, twinClues: { ...full.twinClues, country: "" } })
      .length <= 110,
  );

  // Without their own country a listener is nobody's twin, either way round.
  const nowhere = { ...full, country: "" };
  assert.deepEqual(indexTokens(nowhere), []);
  assert.deepEqual(searchTokens(nowhere), []);
  // A twin lives abroad, so a card naming the searcher's own country fits nobody.
  const home = { ...full, twinClues: { ...full.twinClues, country: "canada" } };
  assert.deepEqual(searchTokens(home), []);
});

test("a search reads the listeners it looks up, and lists close fits apart from twins", async () => {
  const me = make();
  Object.assign(me, {
    city: "Toronto",
    country: "Canada",
    age: 27,
    starSign: "Virgo",
  });
  Object.assign(me.twinClues, {
    city: "Lisbon",
    country: "Portugal",
    age: 24,
    starSign: "Gemini",
    listeningTime: "evening",
    joinedYear: 2012,
  });
  const lisbon = {
    city: "Lisbon",
    country: "Portugal",
    age: 24,
    starSign: "Gemini",
    listeningTime: "evening",
    joinedYear: 2012,
  };
  const twin = Object.assign(make(), lisbon);
  Object.assign(twin.twinClues, {
    city: "Toronto",
    country: "Canada",
    age: 27,
    starSign: "Virgo",
  });
  // Right country, age and star sign; wrong city, listening time and year.
  const close = Object.assign(make(), lisbon, {
    city: "Faro",
    listeningTime: "morning",
    joinedYear: 2019,
  });
  // Two clues agree, which used to be listed and no longer is.
  const passing = Object.assign(make(), {
    country: "Portugal",
    age: 24,
    starSign: "Leo",
  });
  // Everything fits except where they live, or that they never said.
  const neighbour = Object.assign(make(), lisbon, { country: "Canada" });
  const nowhere = Object.assign(make(), lisbon, { country: "" });
  const mine = await saveListener(me.id, me, "");
  for (const other of [twin, close, passing, neighbour, nowhere])
    await saveListener(other.id, other, "");

  const lookedUp = await store().candidates(mine.profile);
  assert.deepEqual(
    lookedUp.map((listener) => listener.profile.id).sort(),
    [twin.id, close.id].sort(),
  );
  const search = await searchTwins(mine);
  assert.deepEqual(
    search.twins.map((match) => match.profile.id),
    [twin.id],
  );
  assert.deepEqual(
    search.near.map((match) => match.profile.id),
    [close.id],
  );
  assert.equal(search.near[0].isTwin, false);
  assert.equal(search.near[0].profile.spotifyUrl, "");
  assert.equal(search.listeners, 5);
  // The twin finds them back, from their side of the index.
  const back = await searchTwins((await store().get(twin.id))!);
  assert.deepEqual(
    back.twins.map((match) => match.profile.id),
    [me.id],
  );
});
