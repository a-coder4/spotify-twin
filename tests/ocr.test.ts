import assert from "node:assert/strict";
import test from "node:test";
import { parseWrappedText } from "../src/lib/ocr";

test("extracts ranked sections and explicit minutes without treating rank as age", () => {
  const result = parseWrappedText(
    `2026 Wrapped\nYour Top Artists\n1. Rosalía\n2. Frank Ocean\n3. SZA\nTop Songs\n1 Pink + White\n2. Snooze\nYour Top 5 Genres\n1. R&B\n2. Indie pop\nYou listened for 48,321 minutes`,
  );
  assert.deepEqual(result.topArtists, ["Rosalía", "Frank Ocean", "SZA"]);
  assert.deepEqual(result.topSongs, ["Pink + White", "Snooze"]);
  assert.deepEqual(result.genres, ["R&B", "Indie pop"]);
  assert.equal(result.minutes, 48321);
  assert.equal(result.twinClues, undefined);
});

test("only extracts twin details from labelled Audio Twin sections", () => {
  const result = parseWrappedText(
    `Your Audio Twin\nCity: Montréal\nCountry: Canada\nAge: 24\nStar sign: Virgo\nListening time: Late night\nJoined Spotify: 2018\nGift song: Good Days`,
  );
  assert.deepEqual(result.twinClues, {
    city: "Montréal",
    country: "Canada",
    age: 24,
    starSign: "Virgo",
    listeningTime: "late night",
    joinedYear: 2018,
    song: "Good Days",
  });
  assert.equal(parseWrappedText("Age: 24\nCity: Berlin").twinClues, undefined);
});

test("does not invent details from bare numbers, locations, or zodiac names", () => {
  assert.deepEqual(
    parseWrappedText("Audio Twin\n24\nBerlin\nLeo\n2024\nMusic for all"),
    {},
  );
  assert.deepEqual(
    parseWrappedText("Audio Twin\nAge: 7\nJoined: 2099\nListening time: 88"),
    {},
  );
});

test("deduplicates ranked lists, bounds lengths, and accepts separate OCR rank lines", () => {
  const result = parseWrappedText(
    "Top Artists\n1\nSZA\n2\nsza\n3\nFrank Ocean\n4\nDjo\n5\nThe Weeknd\n6\nRosalía\n7\nOther",
  );
  assert.deepEqual(result.topArtists, [
    "SZA",
    "Frank Ocean",
    "Djo",
    "The Weeknd",
    "Rosalía",
  ]);
});

test("recognizes labelled minutes and ignores impossible annual totals", () => {
  assert.equal(parseWrappedText("Minutes listened\n25,901").minutes, 25901);
  assert.equal(parseWrappedText("999,999 minutes").minutes, undefined);
  assert.equal(parseWrappedText("2026\n24\n5").minutes, undefined);
});
