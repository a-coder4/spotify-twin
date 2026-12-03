import type { Profile, PublicProfile, TwinMatch } from "./types";

export function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function intersection(left: string[], right: string[]) {
  const rightNames = new Set(right.map(normalize));
  return left.filter(
    (name, index) =>
      rightNames.has(normalize(name)) &&
      left.findIndex((other) => normalize(other) === normalize(name)) === index,
  );
}
function similarity(left: string[], right: string[]) {
  if (!left.length || !right.length) return 0;
  const all = new Set([...left, ...right].map(normalize));
  return intersection(left, right).length / all.size;
}
function clueComparison(
  source: Profile,
  candidate: Profile,
  reciprocal = false,
) {
  const clues = source.twinClues;
  let earned = 0;
  let available = 0;
  let compared = 0;
  const evidence: string[] = [];
  const fields = [
    ["city", "city", 3],
    ["country", "country", 2],
    ["age", "age", 2],
    ["starSign", "star sign", 1],
    ["listeningTime", "listening time", 1],
    ["joinedYear", "Spotify join year", 1],
  ] as const;
  for (const [key, label, weight] of fields) {
    const expected = clues[key];
    if (expected === null || expected === "") continue;
    const actual = candidate[key];
    if (actual === null || actual === "") continue;
    available += weight;
    compared++;
    if (
      actual !== null &&
      actual !== "" &&
      normalize(String(expected)) === normalize(String(actual))
    ) {
      earned += weight;
      evidence.push(
        reciprocal
          ? `Their twin's ${label} matches yours`
          : `Matches your twin's ${label}`,
      );
    }
  }
  if (clues.song && candidate.topSongs.length) {
    available += 3;
    compared++;
    if (
      candidate.topSongs.some(
        (song) => normalize(song) === normalize(clues.song),
      )
    ) {
      earned += 3;
      evidence.push(
        reciprocal
          ? "Your top song matches their twin clue"
          : "Your twin’s song appears in their top tracks",
      );
    }
  }
  return { earned, available, compared, evidence };
}
export function publicProfile(profile: Profile): PublicProfile {
  return {
    id: profile.id,
    name: profile.name,
    city: profile.city,
    country: profile.country,
    bio: profile.bio,
    topArtists: profile.topArtists,
    topSongs: profile.topSongs,
    genres: profile.genres,
    spotifyUrl: profile.shareContact ? profile.spotifyUrl : "",
    instagram: profile.shareContact ? profile.instagram : "",
  };
}
export function matchProfiles(source: Profile, candidate: Profile): TwinMatch {
  const sharedArtists = intersection(source.topArtists, candidate.topArtists);
  const sharedSongs = intersection(source.topSongs, candidate.topSongs);
  const sharedGenres = intersection(source.genres, candidate.genres);
  const parts = [
    { a: source.topArtists, b: candidate.topArtists, weight: 60 },
    { a: source.topSongs, b: candidate.topSongs, weight: 25 },
    { a: source.genres, b: candidate.genres, weight: 15 },
  ];
  const denominator = parts.reduce(
    (total, p) => total + (p.a.length && p.b.length ? p.weight : 0),
    0,
  );
  const tasteScore = denominator
    ? Math.round(
        (parts.reduce(
          (total, p) => total + similarity(p.a, p.b) * p.weight,
          0,
        ) /
          denominator) *
          100,
      )
    : 0;
  const forward = clueComparison(source, candidate);
  const reverse = clueComparison(candidate, source, true);
  const clueDenominator = forward.available + reverse.available;
  const clueScore = clueDenominator
    ? Math.round(((forward.earned + reverse.earned) / clueDenominator) * 100)
    : 0;
  const score =
    clueDenominator && denominator
      ? Math.round(clueScore * 0.7 + tasteScore * 0.3)
      : clueDenominator
        ? clueScore
        : tasteScore;
  const evidence = [...forward.evidence, ...reverse.evidence];
  if (sharedArtists.length)
    evidence.push(
      `${sharedArtists.length} shared top artist${sharedArtists.length === 1 ? "" : "s"}`,
    );
  if (sharedSongs.length)
    evidence.push(
      `${sharedSongs.length} shared top song${sharedSongs.length === 1 ? "" : "s"}`,
    );
  if (sharedGenres.length)
    evidence.push(
      `${sharedGenres.length} shared genre${sharedGenres.length === 1 ? "" : "s"}`,
    );
  return {
    profile: publicProfile(candidate),
    score,
    tasteScore,
    clueScore,
    tasteAvailable: denominator > 0,
    cluesCompared: forward.compared + reverse.compared,
    sharedArtists,
    sharedSongs,
    sharedGenres,
    evidence,
  };
}
