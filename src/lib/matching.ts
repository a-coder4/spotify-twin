import { findCountry, normalize } from "./countries";
import type { Profile, PublicProfile, TwinMatch } from "./types";

export { normalize };
const listing = new Intl.ListFormat("en", { type: "conjunction" });

// Both country boxes are chosen from one list; this also keeps older, typed answers comparable.
const country = (value: string) => findCountry(value) ?? normalize(value);

const fields = [
  ["city", "city", 3],
  ["country", "country", 2],
  ["age", "age", 2],
  ["starSign", "star sign", 1],
  ["listeningTime", "listening time", 1],
  ["joinedYear", "Spotify join year", 1],
  ["joinedMonth", "join month", 1],
] as const;

/** How well `candidate` fits what `source` was told about their twin. */
function clueComparison(source: Profile, candidate: Profile) {
  const clues = source.twinClues;
  const sameCountry =
    !!clues.country && country(clues.country) === country(candidate.country);
  let earned = 0;
  let available = 0;
  let compared = 0;
  const matched: string[] = [];
  for (const [key, label, weight] of fields) {
    const expected = clues[key];
    const actual = candidate[key];
    if (expected === null || expected === "") continue;
    if (actual === null || actual === "") continue;
    const agrees =
      key === "age"
        ? // A birthday may have passed since Wrapped took its snapshot.
          Math.abs(Number(expected) - Number(actual)) <= 1
        : key === "country"
          ? sameCountry
          : normalize(String(expected)) === normalize(String(actual));
    // Few people remember the month they signed up, so it can only ever help:
    // it counts when it agrees (and the years do), and is ignored otherwise.
    if (
      key === "joinedMonth" &&
      (!agrees || clues.joinedYear !== candidate.joinedYear)
    )
      continue;
    available += weight;
    compared++;
    if (agrees) {
      earned += weight;
      matched.push(label);
    }
    // The card says "located close to", so the next town over is a near miss,
    // not a flat contradiction.
    else if (key === "city" && sameCountry) earned += 1;
  }
  return { earned, available, compared, matched };
}

/** Legacy index keys retained for stored-document compatibility, never a search cutoff. */
const searchKey = (starSign: string, age: number) =>
  `${normalize(starSign)}|${age}`;
/** Where a listener is filed. `twin` is blank until they give their twin's age and star sign. */
export function keysOf(profile: Profile) {
  const { starSign, age } = profile.twinClues;
  return {
    self: profile.age === null ? "" : searchKey(profile.starSign, profile.age),
    twin: starSign && age !== null ? searchKey(starSign, age) : "",
  };
}
// A year either way, the same allowance the comparison makes.
const around = (key: string) => {
  if (!key) return [];
  const [starSign, age] = key.split("|");
  return [-1, 0, 1].map((shift) => searchKey(starSign, Number(age) + shift));
};
/** Optional index hints. Stores currently page through every listener for full recall. */
export function keysToSearch(profile: Profile) {
  const keys = keysOf(profile);
  return { self: around(keys.twin), twin: around(keys.self) };
}

// Words every "How we're connected" card shares; what is left is the two
// listeners' own artists, genre, song and play count.
const filler = new Set(
  "a an and are as at both by each for from has have in is it more of on our than the times to top we with without you your".split(
    " ",
  ),
);
const distinctive = (text: string) =>
  new Set(
    normalize(text)
      .split(" ")
      .filter((word) => word && !filler.has(word)),
  );
/**
 * Similar card wording is supporting context, not proof of identity. Spotify
 * does not document identical cards or reciprocal pairings as guarantees.
 */
export function sameConnection(left: string, right: string) {
  const a = distinctive(left);
  const b = distinctive(right);
  if (a.size < 3 || b.size < 3) return false;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / (a.size + b.size - shared) >= 0.75;
}

/**
 * A twin needs at least this many clues agreeing, and this share of everything
 * that could be compared. Two matching facts and a contradiction is not a twin.
 */
export const TWIN_MIN_MATCHES = 3;
export const TWIN_MIN_FIT = 80;

/** Contact links are for possible twins only; everyone else sees a name and a rough location. */
export function publicProfile(
  profile: Profile,
  withContact = false,
): PublicProfile {
  return {
    id: profile.id,
    name: profile.name,
    city: profile.city,
    country: profile.country,
    spotifyUrl: withContact ? profile.spotifyUrl : "",
  };
}
export function matchProfiles(source: Profile, candidate: Profile): TwinMatch {
  const forward = clueComparison(source, candidate);
  const reverse = clueComparison(candidate, source);
  // Typed from memory or cropped, the two cards may differ, so like the join
  // month this only counts when it agrees.
  const connected = sameConnection(
    source.twinClues.connection,
    candidate.twinClues.connection,
  );
  const available = forward.available + reverse.available;
  const score = available
    ? Math.round(((forward.earned + reverse.earned) / available) * 100)
    : 0;
  const matched = new Set([...forward.matched, ...reverse.matched]).size;
  // One line per direction keeps a strong match readable instead of a wall of ticks.
  const evidence: string[] = [];
  if (connected)
    evidence.push(
      "Your connection cards have similar wording (supporting context only)",
    );
  if (forward.matched.length)
    evidence.push(`They fit your twin’s ${listing.format(forward.matched)}`);
  if (reverse.matched.length)
    evidence.push(`You fit their twin’s ${listing.format(reverse.matched)}`);
  // Spotify places Audio Twins in different countries. Unknown countries need
  // more information; contradictory country clues cannot be outweighed by trivia.
  const differentCountries =
    !!source.country &&
    !!candidate.country &&
    country(source.country) !== country(candidate.country);
  const countryConflict = (a: Profile, b: Profile) =>
    !!a.twinClues.country &&
    !!b.country &&
    country(a.twinClues.country) !== country(b.country);
  const isTwin =
    differentCountries &&
    !countryConflict(source, candidate) &&
    !countryConflict(candidate, source) &&
    matched >= TWIN_MIN_MATCHES &&
    Math.max(forward.matched.length, reverse.matched.length) >=
      TWIN_MIN_MATCHES &&
    score >= TWIN_MIN_FIT;
  const { song, songArtist, songPlays, connection } = candidate.twinClues;
  return {
    profile: publicProfile(candidate, isTwin),
    score,
    matched,
    cluesCompared: fields.filter(([key]) =>
      [source, candidate].some((a, index) => {
        const b = index ? source : candidate;
        return (
          a.twinClues[key] !== null &&
          a.twinClues[key] !== "" &&
          b[key] !== null &&
          b[key] !== "" &&
          (key !== "joinedMonth" ||
            (a.twinClues.joinedYear === b.joinedYear &&
              a.twinClues.joinedMonth === b.joinedMonth))
        );
      }),
    ).length,
    isTwin,
    sameConnection: connected,
    evidence,
    theirCard:
      isTwin && (song || connection)
        ? { song, songArtist, songPlays, connection }
        : null,
  };
}
