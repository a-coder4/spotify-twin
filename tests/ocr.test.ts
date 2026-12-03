import assert from "node:assert/strict";
import test from "node:test";
import { parseTwinCards } from "../src/lib/ocr";

// Recognised text arrives in one of two shapes depending on the image: the two
// columns of the card merged into rows, or every block on a line of its own.
const twinInRows = `My Audio Twin
Located closeto:
Lyon, France
Age Star sign
27 Scorpio
Usually listens Joined Spotify
Morning March
2015
_ SPOTIFY.COM/WRAPPED.
( f`;
const twinInBlocks = `Ce)

My Audio Twin

Located close to:

Lyon, France

Age

Star sign

27

Scorpio

Usually listens

Joined Spotify

Morning

March

2015

—

IFY.COM/WRA`;
const twin = {
  city: "Lyon",
  country: "France",
  age: 27,
  starSign: "Scorpio",
  listeningTime: "morning",
  joinedMonth: 3,
  joinedYear: 2015,
};

test("reads every detail on the Audio Twin card, however its columns came out", () => {
  assert.deepEqual(parseTwinCards(twinInRows), {
    cards: ["twin"],
    clues: twin,
  });
  assert.deepEqual(parseTwinCards(twinInBlocks).clues, twin);
});

test("keeps the join year apart from the age, and forgives a misread letter", () => {
  const { clues } = parseTwinCards(
    `My Audio Twin\nLocated close to: São Paulo, Brazil\nAge Star sign\n102 Sagitarius\nUsually listens Joined Spotify\nLate night Novernber\n2009`,
  );
  assert.deepEqual(clues, {
    city: "São Paulo",
    country: "Brazil",
    age: 102,
    starSign: "Sagittarius",
    listeningTime: "late night",
    joinedMonth: 11,
    joinedYear: 2009,
  });
  // A place name long enough to wrap after its comma.
  assert.deepEqual(
    parseTwinCards("Located close to:\nSan Francisco,\nUnited States\nAge\n44")
      .clues,
    { city: "San Francisco", country: "United States", age: 44 },
  );
  // The country box is a list, so the country is matched to it: another
  // spelling, or one wrong letter, still lands on the listed name.
  const place = (line: string) =>
    parseTwinCards(`Located close to:\n${line}\nAge\n44`).clues;
  assert.equal(place("Leeds, UK").country, "United Kingdom");
  assert.equal(place("Bergen, Nonway").country, "Norway");
  // What follows the comma is not always a country; then nothing is dropped.
  assert.deepEqual(place("Austin, Texas"), { city: "Austin, Texas", age: 44 });
});

test("reads the song, its artists and the play count from the twin’s library screen", () => {
  const { cards, clues } = parseTwinCards(
    `11:53 & ol > G&D\n< ul 3Nights- Dominic Fike ))\nFrom your\ntwin’s library\n3Nights\nDominic Fike\nThey’ve played it 1,204 times. We think you might\nlike it too.\nNext\nNV; Add to Liked Songs`,
  );
  assert.deepEqual(cards, ["song"]);
  assert.deepEqual(clues, {
    song: "3 Nights",
    songArtist: "Dominic Fike",
    songPlays: 1204,
  });
});

test("a wrapped title is rejoined, and lettering on the cover art is not mistaken for it", () => {
  const wrapped = parseTwinCards(
    `ul The Night We Met Again - Lord Huron\nFrom your\ntwin’s library\nLORD HURON\nThe Night We\nMet Again\nLord Huron\nThey’ve played it 61 times.`,
  ).clues;
  assert.equal(wrapped.song, "The Night We Met Again");
  assert.equal(wrapped.songArtist, "Lord Huron");
  const cover = parseTwinCards(
    `ul Ribs - Lorde\nFrom your\ntwin’s library\nPURE HEROINE\nRibs\nLorde\nThey’ve played it 9 times.`,
  ).clues;
  assert.equal(cover.song, "Ribs");
});

test("copies the “How we’re connected” sentences and nothing around them", () => {
  const sentences =
    "We both jump from Phoebe Bridgers to Bad Bunny without missing a beat. We both have Indie Pop as a top genre. We each played Motion Sickness by Phoebe Bridgers more than 40 times.";
  const { cards, clues } = parseTwinCards(
    `How We’re Connected\nAS\nPS\nef i)\n5\nWe both jump from Phoebe Bridgers to Bad Bunny\nwithout missing a beat.\nWe both have Indie Pop asa top genre. We each played\nMotion Sickness by Phoebe Bridgers more than 40 times.\nra\nbe ore a\nsed Sa aie\nSPOTIFY.COM/WRAPPED`,
  );
  assert.deepEqual(cards, ["connection"]);
  assert.deepEqual(clues, { connection: sentences });
});

test("one long screenshot of all three screens fills everything", () => {
  const { cards, clues } = parseTwinCards(
    `${twinInRows}\nFrom your\ntwin’s library\nRibs\nLorde\nThey’ve played it 9 times.\nHow We’re Connected\nWe both have Art Pop as a top genre.`,
  );
  assert.deepEqual(cards, ["twin", "song", "connection"]);
  assert.deepEqual(clues, {
    ...twin,
    song: "Ribs",
    songArtist: "Lorde",
    songPlays: 9,
    connection: "We both have Art Pop as a top genre.",
  });
});

test("invents nothing from text that is not one of the twin screens", () => {
  assert.deepEqual(
    parseTwinCards(
      "Top Artists\n1. SZA\nAge of Consent\n35 times\nLibra\nNovember 2012",
    ),
    { cards: [], clues: {} },
  );
  // Labels with nothing believable beside them stay empty.
  assert.deepEqual(
    parseTwinCards(
      "My Audio Twin\nAge Star sign\n7 Dragon\nUsually listens Joined Spotify\nSometimes Smarch\n2099",
    ),
    { cards: [], clues: {} },
  );
});
