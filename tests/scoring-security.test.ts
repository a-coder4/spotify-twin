import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keysOf,
  keysToSearch,
  matchProfiles,
  sameConnection,
} from "../src/lib/matching";
import { emptyProfile, type Profile } from "../src/lib/types";
import { appOrigin, checkOrigin, clientIp } from "../src/lib/server";

const make = (id: string): Profile => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
  id,
  name: id,
  createdAt: "",
  updatedAt: "",
});
test("matches use only the clues both sides gave, and say how many", () => {
  const a = make("a"),
    b = make("b");
  a.twinClues.city = "Paris";
  a.twinClues.age = 28;
  b.city = "Paris";
  const match = matchProfiles(a, b);
  assert.equal(match.score, 100);
  assert.equal(match.cluesCompared, 1);
  assert.equal(match.matched, 1);
  b.age = 30;
  const contradictory = matchProfiles(a, b);
  assert.equal(contradictory.cluesCompared, 2);
  assert.equal(contradictory.matched, 1);
  assert.equal(contradictory.score, 60);
});
test("a twin needs three agreeing clues and no real contradiction", () => {
  const a = make("a"),
    b = make("b");
  a.country = "Canada";
  Object.assign(a.twinClues, { city: "Lima", country: "Peru", age: 24 });
  Object.assign(b, { city: "Lima", country: "Peru", age: 31 });
  // Right place, wrong person: two facts agree and one flatly does not.
  assert.equal(matchProfiles(a, b).score, 71);
  assert.equal(matchProfiles(a, b).isTwin, false);
  // A birthday since Wrapped still counts as the same age.
  b.age = 25;
  assert.equal(matchProfiles(a, b).isTwin, true);
  assert.equal(matchProfiles(b, a).isTwin, true);
  // Two agreeing clues are not enough on their own, however perfect the fit.
  a.twinClues.age = null;
  assert.equal(matchProfiles(a, b).score, 100);
  assert.equal(matchProfiles(a, b).isTwin, false);
});
test("“close to” a city forgives the next town over, but not a different country", () => {
  const a = make("a"),
    b = make("b");
  a.country = "Canada";
  Object.assign(a.twinClues, {
    city: "Oslo",
    country: "Norway",
    age: 31,
    starSign: "Libra",
    listeningTime: "evening",
    joinedYear: 2012,
  });
  Object.assign(b, {
    city: "Sandvika",
    country: "norway",
    age: 31,
    starSign: "Libra",
    listeningTime: "evening",
    joinedYear: 2012,
  });
  // Everything else lines up, so a neighbouring town does not rule them out.
  const nearby = matchProfiles(a, b);
  assert.equal(nearby.score, 80);
  assert.equal(nearby.isTwin, true);
  assert.equal(nearby.evidence[0].includes("city"), false);
  // With less to go on, the same near miss is not enough.
  b.joinedYear = null;
  assert.equal(matchProfiles(a, b).isTwin, false);
  b.joinedYear = 2012;
  b.country = "Sweden";
  assert.equal(matchProfiles(a, b).isTwin, false);
  // People write their country their own way.
  a.twinClues.country = "United Kingdom";
  b.country = "UK";
  assert.ok(matchProfiles(a, b).evidence[0].includes("country"));
});
test("the join month can add to a match but never counts against one", () => {
  const a = make("a"),
    b = make("b");
  Object.assign(a.twinClues, {
    country: "Chile",
    age: 40,
    joinedYear: 2014,
    joinedMonth: 11,
  });
  Object.assign(b, { country: "Chile", age: 40, joinedYear: 2014 });
  assert.equal(matchProfiles(a, b).cluesCompared, 3);
  b.joinedMonth = 11;
  assert.equal(matchProfiles(a, b).matched, 4);
  assert.ok(matchProfiles(a, b).evidence[0].endsWith("and join month"));
  // Misremembering the month is not held against anyone.
  b.joinedMonth = 2;
  const forgetful = matchProfiles(a, b);
  assert.equal(forgetful.cluesCompared, 3);
  assert.equal(forgetful.score, 100);
  // The same month of a different year is no match at all.
  b.joinedMonth = 11;
  b.joinedYear = 2019;
  assert.equal(matchProfiles(a, b).matched, 2);
});
test("matching “How we’re connected” screens count, however they were read", () => {
  const card =
    "We both jump from Phoebe Bridgers to Bad Bunny without missing a beat. We both have Indie Pop as a top genre. We each played Motion Sickness by Phoebe Bridgers more than 40 times.";
  // The same card through a worse reading: a merged word, a lost full stop.
  const misread = card.replace("as a top", "asa top").replace(/\.$/, "");
  const another =
    "We both jump from Drake to Karol G without missing a beat. We both have Trap Latino as a top genre. We each played Provenza by Karol G more than 40 times.";
  assert.equal(sameConnection(card, misread), true);
  assert.equal(sameConnection(card, another), false);
  assert.equal(sameConnection(card, ""), false);
  assert.equal(sameConnection("We both", "We both"), false);

  const a = make("a"),
    b = make("b");
  Object.assign(a.twinClues, { country: "Spain", age: 30, connection: card });
  Object.assign(b, { country: "Spain", age: 30 });
  b.twinClues.connection = misread;
  const twins = matchProfiles(a, b);
  assert.equal(twins.sameConnection, true);
  assert.equal(twins.isTwin, false);
  assert.equal(
    twins.evidence[0],
    "Your connection cards have similar wording (supporting context only)",
  );
  // Somebody else's card neither helps nor hurts.
  b.twinClues.connection = another;
  const strangers = matchProfiles(a, b);
  assert.equal(strangers.sameConnection, false);
  assert.equal(strangers.score, 100);
  assert.equal(strangers.isTwin, false);
});
test("only a possible twin is shown the song and wording from the other’s cards", () => {
  const a = make("a"),
    b = make("b");
  a.country = "Canada";
  Object.assign(a.twinClues, { city: "Lima", country: "Peru", age: 24 });
  Object.assign(b, { city: "Lima", country: "Peru", age: 24 });
  Object.assign(b.twinClues, {
    song: "Ribs",
    songArtist: "Lorde",
    songPlays: 9,
    connection: "We both have Art Pop as a top genre.",
  });
  assert.deepEqual(matchProfiles(a, b).theirCard, {
    song: "Ribs",
    songArtist: "Lorde",
    songPlays: 9,
    connection: "We both have Art Pop as a top genre.",
  });
  b.age = 50;
  assert.equal(matchProfiles(a, b).isTwin, false);
  assert.equal(matchProfiles(a, b).theirCard, null);
});
test("legacy index keys remain compatible without restricting candidate retrieval", () => {
  const a = make("a");
  Object.assign(a, { age: 27, starSign: "Virgo" });
  Object.assign(a.twinClues, { age: 24, starSign: "Gemini" });
  assert.deepEqual(keysOf(a), { self: "virgo|27", twin: "gemini|24" });
  // A year either way, as the comparison itself allows.
  assert.deepEqual(keysToSearch(a), {
    self: ["gemini|23", "gemini|24", "gemini|25"],
    twin: ["virgo|26", "virgo|27", "virgo|28"],
  });
  // Without both about the twin there is nothing to look them up by; this
  // listener can still be found by whoever was told about them.
  a.twinClues.starSign = "";
  assert.equal(keysOf(a).twin, "");
  assert.deepEqual(keysToSearch(a).self, []);
  assert.equal(keysToSearch(a).twin.length, 3);
});
test("origin validation handles Next internal host and rejects missing or malicious origins", () => {
  const origin = process.env.APP_ORIGIN;
  delete process.env.APP_ORIGIN;
  try {
    assert.doesNotThrow(() =>
      checkOrigin(
        new Request("http://0.0.0.0:3000/api/profile", {
          headers: { host: "localhost:3000", origin: "http://localhost:3000" },
        }),
      ),
    );
    assert.throws(() =>
      checkOrigin(new Request("http://localhost:3000/api/profile")),
    );
    assert.throws(() =>
      checkOrigin(
        new Request("http://localhost:3000/api/profile", {
          headers: { origin: "https://attacker.example" },
        }),
      ),
    );
    assert.throws(() =>
      checkOrigin(
        new Request("http://localhost:3000/api/profile", {
          headers: { origin: "null" },
        }),
      ),
    );
  } finally {
    if (origin) process.env.APP_ORIGIN = origin;
    else delete process.env.APP_ORIGIN;
  }
});
test("forwarded headers are believed only behind Vercel or a trusted proxy", () => {
  const saved = {
    TRUST_PROXY: process.env.TRUST_PROXY,
    VERCEL: process.env.VERCEL,
    APP_ORIGIN: process.env.APP_ORIGIN,
  };
  for (const name of Object.keys(saved)) delete process.env[name];
  const forwarded = new Request("http://localhost:3000/api/profile", {
    headers: {
      host: "twins.example.com",
      "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      "x-forwarded-proto": "https",
    },
  });
  try {
    assert.equal(clientIp(forwarded), "shared");
    assert.equal(appOrigin(forwarded), "http://twins.example.com");
    process.env.VERCEL = "1";
    assert.equal(clientIp(forwarded), "203.0.113.9");
    assert.equal(appOrigin(forwarded), "https://twins.example.com");
    // A pinned origin always wins, with or without a stray trailing slash.
    process.env.APP_ORIGIN = "https://spotifindmytwin.example/";
    assert.equal(appOrigin(forwarded), "https://spotifindmytwin.example");
  } finally {
    for (const [name, value] of Object.entries(saved))
      if (value) process.env[name] = value;
      else delete process.env[name];
  }
});
test("untrusted forwarded headers cannot evade shared rate limits", () => {
  const trust = process.env.TRUST_PROXY;
  const vercel = process.env.VERCEL;
  delete process.env.TRUST_PROXY;
  delete process.env.VERCEL;
  try {
    assert.equal(
      clientIp(
        new Request("http://localhost", {
          headers: { "x-forwarded-for": "fake-ip" },
        }),
      ),
      "shared",
    );
  } finally {
    if (trust) process.env.TRUST_PROXY = trust;
    if (vercel) process.env.VERCEL = vercel;
  }
});
