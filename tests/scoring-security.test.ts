import { test } from "node:test";
import assert from "node:assert/strict";
import { matchProfiles } from "../src/lib/matching";
import { emptyProfile, type Profile } from "../src/lib/types";
import { checkOrigin, clientIp } from "../src/lib/server";

const make = (id: string): Profile => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
  id,
  name: id,
  createdAt: "",
  updatedAt: "",
});
test("clue-only matches use available evidence and expose the comparison count", () => {
  const a = make("a"),
    b = make("b");
  a.twinClues.city = "Paris";
  a.twinClues.age = 28;
  b.city = "Paris";
  const match = matchProfiles(a, b);
  assert.equal(match.clueScore, 100);
  assert.equal(match.score, 100);
  assert.equal(match.cluesCompared, 1);
  assert.equal(match.tasteAvailable, false);
  b.age = 30;
  const contradictory = matchProfiles(a, b);
  assert.equal(contradictory.cluesCompared, 2);
  assert.equal(contradictory.clueScore, 60);
});
test("music weights rebalance only across categories both listeners supply", () => {
  const a = make("a"),
    b = make("b");
  a.topArtists = ["Björk"];
  b.topArtists = ["Bjork"];
  a.topSongs = ["Hyperballad"];
  const result = matchProfiles(a, b);
  assert.equal(result.tasteScore, 100);
  assert.equal(result.cluesCompared, 0);
  b.topSongs = ["Different song"];
  assert.equal(matchProfiles(a, b).tasteScore, 71);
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
test("untrusted forwarded headers cannot evade shared rate limits", () => {
  const trust = process.env.TRUST_PROXY;
  delete process.env.TRUST_PROXY;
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
  }
});
