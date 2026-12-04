import { createHash } from "node:crypto";
import { normalize } from "./countries";
import { countryKey } from "./matching";
import type { Profile, TwinClues } from "./types";

/**
 * How a search finds the few listeners worth comparing without reading everyone.
 *
 * Each listener is stored with a list of short keys (`indexTokens`). A search
 * works out which keys its twin would have to carry (`searchTokens`) and asks
 * the database only for listeners holding one of them.
 *
 * The keys follow the matching rules in matching.ts, and must keep following
 * them. A possible twin or close fit (`closeFit` there) needs:
 *
 * - both listeners' own countries, and those two differ;
 * - neither twin card's country contradicting the other listener's country;
 * - three clues agreeing in one direction: what one was told about their twin
 *   against the other's own details.
 *
 * So a key is the two countries involved plus two or three agreeing details.
 * When a card names the other's country, that country is one of the three
 * agreeing clues and the key carries two more; when it does not, the key
 * carries three. Anyone `matchProfiles` would call a close fit shares at least
 * one key with the searcher (tests/search-index.test.ts checks this against
 * thousands of generated pairs). The reverse does not hold, and need not: a
 * shared key only earns a comparison.
 *
 * Bump INDEX_VERSION when the keys change, then run `npm run firebase:reindex`.
 */
export const INDEX_VERSION = 1;

const SLOTS = [
  "city",
  "age",
  "starSign",
  "listeningTime",
  "joinedYear",
  "joinedMonth",
] as const;
type Slot = (typeof SLOTS)[number];
type Details = Pick<TwinClues, Slot>;

// The same test matching.ts uses to skip a clue.
const blank = (value: unknown) => value === null || value === "";

/**
 * Each detail as it is filed. Someone asking is given the ages a year either
 * side as well, the allowance the comparison makes.
 */
function filed(details: Details, asking: boolean) {
  const found = new Map<Slot, string[]>();
  for (const slot of SLOTS) {
    const value = details[slot];
    if (blank(value)) continue;
    if (slot === "age") {
      const age = Number(value);
      if (!Number.isFinite(age)) continue;
      const ages = [Math.floor(age)];
      if (asking) ages.push(Math.floor(age - 1), Math.floor(age + 1));
      found.set(slot, [...new Set(ages)].map(String));
    } else if (slot === "joinedMonth")
      // A month only agrees when the years are the same, or both missing.
      found.set(slot, [
        `${normalize(String(value))}/${String(details.joinedYear ?? "")}`,
      ]);
    else found.set(slot, [normalize(String(value))]);
  }
  return found;
}

/** Every way of choosing `size` of the details, written out one per line. */
function groups(found: Map<Slot, string[]>, size: 2 | 3) {
  const present = SLOTS.filter((slot) => found.has(slot));
  const lines: string[] = [];
  const choose = (from: number, chosen: Slot[]) => {
    if (chosen.length < size) {
      for (let index = from; index < present.length; index++)
        choose(index + 1, [...chosen, present[index]]);
      return;
    }
    // With a year given, the month agrees only where the year already does,
    // so a group holding the month without it could never be the only one.
    if (
      chosen.includes("joinedMonth") &&
      found.has("joinedYear") &&
      !chosen.includes("joinedYear")
    )
      return;
    let written = [""];
    for (const slot of chosen)
      written = written.flatMap((line) =>
        found.get(slot)!.map((value) => `${line}${slot}=${value}\u0001`),
      );
    lines.push(...written);
  };
  choose(0, []);
  return lines;
}

// 48 bits: short enough to store by the dozen, long enough that two different
// keys almost never collide. A collision only costs one wasted comparison.
const token = (...parts: string[]) =>
  createHash("sha256")
    .update(parts.join("\u0002"))
    .digest("base64url")
    .slice(0, 8);

const NONE = "-";
const named = (country: string) => `=${countryKey(country)}`;

/** The keys a listener is stored under. None without a country: they cannot be anyone's twin yet. */
export function indexTokens(profile: Profile): string[] {
  if (!profile.country) return [];
  const own = named(profile.country);
  const told = profile.twinClues.country
    ? named(profile.twinClues.country)
    : NONE;
  const self = filed(profile, false);
  const twin = filed(profile.twinClues, false);
  const keys = new Set<string>();
  // Found by their own details: by a searcher whose card names this country...
  for (const pair of groups(self, 2)) keys.add(token("a", own, told, pair));
  // ...or by one whose card names none.
  for (const three of groups(self, 3)) keys.add(token("d", told, three));
  // Found by what their card says about their twin.
  if (told !== NONE)
    for (const pair of groups(twin, 2)) {
      keys.add(token("b", own, told, pair));
      keys.add(token("e", told, pair));
    }
  else
    for (const three of groups(twin, 3)) {
      keys.add(token("c", own, three));
      keys.add(token("f", three));
    }
  return [...keys].sort();
}

/** The keys this listener's possible twins and close fits are stored under. */
export function searchTokens(profile: Profile): string[] {
  if (!profile.country) return [];
  const own = named(profile.country);
  const told = profile.twinClues.country
    ? named(profile.twinClues.country)
    : NONE;
  // A twin lives in another country, so a card naming this one fits nobody.
  if (told === own) return [];
  const wanted = filed(profile.twinClues, true);
  const mine = filed(profile, true);
  // Their card must name this listener's country, or no country at all.
  const theirCard = [NONE, own];
  const keys = new Set<string>();
  if (told !== NONE) {
    for (const pair of groups(wanted, 2))
      for (const card of theirCard) keys.add(token("a", told, card, pair));
    for (const pair of groups(mine, 2)) keys.add(token("b", told, own, pair));
    for (const three of groups(mine, 3)) keys.add(token("c", told, three));
  } else {
    for (const three of groups(wanted, 3))
      for (const card of theirCard) keys.add(token("d", card, three));
    for (const pair of groups(mine, 2)) keys.add(token("e", own, pair));
    for (const three of groups(mine, 3)) keys.add(token("f", three));
  }
  return [...keys];
}

/** Whether a search for `profile` would look `other` up. */
export function indexed(profile: Profile, other: Profile) {
  const held = new Set(indexTokens(other));
  return searchTokens(profile).some((key) => held.has(key));
}
