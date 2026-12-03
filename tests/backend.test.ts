import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { emptyProfile, type Profile } from "../src/lib/types";
import { matchProfiles, normalize } from "../src/lib/matching";
import { emailSchema, profileSchema } from "../src/lib/validation";
import { linkIn, mailbox } from "./mailbox";

// These run against the in-memory store, or against the Firestore emulator when
// FIRESTORE_EMULATOR_HOST is set (npm run test:firestore). Never a real project.
delete process.env.FIREBASE_SERVICE_ACCOUNT;

let box: Awaited<ReturnType<typeof mailbox>>;
let profile: typeof import("../src/app/api/profile/route");
let alert: typeof import("../src/app/api/alert/route");
let back: typeof import("../src/app/api/link/route");
let link: typeof import("../src/app/t/[key]/route");
let data: typeof import("../src/lib/store");
let server: typeof import("../src/lib/server");
let aliceCookie = "";
let bobCookie = "";
let aliceId = "";
let returnKey = "";
const request = (
  route: string,
  method = "GET",
  body?: unknown,
  cookie = "",
  origin = "http://localhost",
) =>
  new Request(`http://localhost/${route}`, {
    method,
    headers: {
      origin,
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const cookie = (response: Response) =>
  response.headers.get("set-cookie")!.split(";")[0];
const open = (key: string) =>
  link.GET(request(`t/${key}`), { params: Promise.resolve({ key }) });
// Each pair describes the other: Alice and Bob, Carol and Dana, Erin and Finn.
const people = {
  Alice: { city: "London", country: "UK", age: 27, starSign: "Virgo" },
  Bob: { city: "Lisbon", country: "Portugal", age: 24, starSign: "Gemini" },
  Carol: { city: "Oslo", country: "Norway", age: 33, starSign: "Aries" },
  Dana: { city: "Lima", country: "Peru", age: 30, starSign: "Leo" },
  Erin: { city: "Cork", country: "Ireland", age: 41, starSign: "Pisces" },
  Finn: { city: "Turku", country: "Finland", age: 45, starSign: "Libra" },
} as const;
type Name = keyof typeof people;
const twinOf: Record<Name, Name> = {
  Alice: "Bob",
  Bob: "Alice",
  Carol: "Dana",
  Dana: "Carol",
  Erin: "Finn",
  Finn: "Erin",
};
const input = (name: Name, email = "") => ({
  ...emptyProfile,
  ...people[name],
  name,
  spotifyUrl: `https://open.spotify.com/user/${name.toLowerCase()}`,
  twinClues: { ...emptyProfile.twinClues, ...people[twinOf[name]] },
  email,
  consent: true,
});
const join = async (name: Name, email = "", as = "") => {
  const response = await profile.PUT(
    request("api/profile", "PUT", input(name, email), as),
  );
  assert.equal(response.status, 200);
  const text = await response.text();
  return {
    cookie: as || cookie(response),
    text,
    body: JSON.parse(text),
    id: JSON.parse(text).profile.id as string,
  };
};
const mine = async (as: string) =>
  (await profile.GET(request("api/profile", "GET", undefined, as))).json();
const emailSettings = ["SMTP_HOST", "SMTP_PORT", "EMAIL_FROM"] as const;
function emailOn() {
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(box.port);
  process.env.EMAIL_FROM = "spotifindmytwin <twins@example.com>";
}
function emailOff() {
  for (const name of emailSettings) delete process.env[name];
}

before(async () => {
  box = await mailbox();
  process.env.APP_ORIGIN = "http://localhost";
  emailOff();
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  if (emulator)
    await fetch(
      `http://${emulator}/emulator/v1/projects/${process.env.GCLOUD_PROJECT || "demo-spotifindmytwin"}/databases/(default)/documents`,
      { method: "DELETE" },
    );
  [profile, alert, back, link, data, server] = await Promise.all([
    import("../src/app/api/profile/route"),
    import("../src/app/api/alert/route"),
    import("../src/app/api/link/route"),
    import("../src/app/t/[key]/route"),
    import("../src/lib/store"),
    import("../src/lib/server"),
  ]);
});
after(async () => {
  emailOff();
  await box.close();
});

test("matching normalizes names, calls a mutual clue fit a twin, and keeps contact for twins", () => {
  assert.equal(normalize("  BJÖRK! "), "bjork");
  const stored = (name: Name): Profile => {
    const { consent, email, ...answers } = input(name);
    void [consent, email];
    return { ...answers, id: name, createdAt: "", updatedAt: "" };
  };
  const twin = matchProfiles(stored("Alice"), {
    ...stored("Bob"),
    city: "  LISBON ",
  });
  assert.equal(twin.score, 100);
  assert.equal(twin.matched, 4);
  assert.equal(twin.isTwin, true);
  assert.equal(twin.profile.spotifyUrl, "https://open.spotify.com/user/bob");
  assert.deepEqual(twin.evidence, [
    "They fit your twin’s city, country, age, and star sign",
    "You fit their twin’s city, country, age, and star sign",
  ]);
  assert.equal("twinClues" in twin.profile, false);
  assert.equal("age" in twin.profile, false);

  // They were told about Alice, but Alice was told about somebody else: no twin, no contact.
  const stranger = matchProfiles(stored("Alice"), {
    ...stored("Bob"),
    city: "Osaka",
    country: "Japan",
    age: 41,
    starSign: "Leo",
  });
  assert.equal(stranger.isTwin, false);
  assert.equal(stranger.profile.spotifyUrl, "");
  assert.ok(stranger.score > 0);
});

test("only age and star sign are required; minors, missing consent and bad links are refused", () => {
  const rejects = (change: object) =>
    assert.equal(
      profileSchema.safeParse({ ...input("Alice"), ...change }).success,
      false,
    );
  rejects({ age: 17 });
  rejects({ age: null });
  rejects({ consent: false });
  rejects({ spotifyUrl: "javascript:alert(1)" });
  rejects({ spotifyUrl: "https://open.spotify.com.evil.com/user/a" });
  rejects({ starSign: "" });
  rejects({ starSign: "Ophiuchus" });
  rejects({ country: "Atlantis" });
  rejects({ email: "not an address" });
  rejects({ twinClues: { ...input("Alice").twinClues, joinedMonth: 13 } });
  rejects({ twinClues: { ...input("Alice").twinClues, starSign: "Dragon" } });
  // Nothing else is needed: no name, no place, no email, nothing about the twin.
  const least = profileSchema.parse({
    ...emptyProfile,
    age: 30,
    starSign: "Leo",
    consent: true,
  });
  assert.equal(least.profile.name, "");
  assert.equal(least.email, "");
  assert.deepEqual(least.profile.twinClues, emptyProfile.twinClues);
  // A country is saved under its listed name, however it was written.
  assert.equal(
    profileSchema.parse(input("Alice")).profile.country,
    "United Kingdom",
  );
  assert.equal(
    profileSchema.parse(input("Bob")).profile.twinClues.country,
    "United Kingdom",
  );
  const parsed = profileSchema.parse({
    ...input("Alice", "  Alice@Example.COM "),
    // The card says what it says, even about a twin younger than we admit.
    twinClues: { ...input("Alice").twinClues, age: 16, joinedMonth: 11 },
  });
  assert.equal(parsed.profile.twinClues.age, 16);
  // The email is tidied, and kept out of the answers others are matched against.
  assert.equal(parsed.email, "alice@example.com");
  assert.equal("email" in parsed.profile, false);
  assert.equal("consent" in parsed.profile, false);
});

test("email addresses are tidied or refused", () => {
  assert.equal(
    emailSchema.parse({ email: " Alice@Example.com " }).email,
    "alice@example.com",
  );
  for (const email of [
    "",
    "alice",
    "alice@",
    "@example.com",
    "a b@example.com",
  ])
    assert.equal(emailSchema.safeParse({ email }).success, false);
});

test("a new visitor has nothing saved, and saving needs no account", async () => {
  const empty = await profile.GET(request("api/profile"));
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { profile: null, search: null });

  const response = await profile.PUT(
    request("api/profile", "PUT", input("Alice")),
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/i);
  aliceCookie = cookie(response);
  const body = await response.json();
  aliceId = body.profile.id;
  assert.deepEqual(body.search.twins, []);
  assert.equal(body.search.listeners, 0);
  assert.equal(body.search.alert, null);
  // Only a hash of the cookie is stored.
  const token = aliceCookie.split("=")[1];
  assert.equal(await data.store().session(token), null);
  assert.equal(
    (await data.store().session(server.hash(token)))?.listenerId,
    aliceId,
  );

  const again = await mine(aliceCookie);
  assert.equal(again.profile.twinClues.city, "Lisbon");
});

test("cross-origin writes are refused and change nothing", async () => {
  const response = await profile.PUT(
    request(
      "api/profile",
      "PUT",
      { ...input("Alice"), city: "Hijacked" },
      aliceCookie,
      "https://evil.example",
    ),
  );
  assert.equal(response.status, 403);
  assert.equal((await data.store().get(aliceId))!.profile.city, "London");
  for (const [route, method] of [
    [profile.DELETE, "api/profile"],
    [alert.DELETE, "api/alert"],
  ] as const)
    assert.equal(
      (
        await route(
          request(
            method,
            "DELETE",
            undefined,
            aliceCookie,
            "https://evil.example",
          ),
        )
      ).status,
      403,
    );
  assert.equal(
    (
      await back.POST(
        request(
          "api/link",
          "POST",
          { email: "alice@example.com" },
          "",
          "https://evil.example",
        ),
      )
    ).status,
    403,
  );
  assert.ok(await data.store().get(aliceId));
});

test("an email alert needs saved answers and a real address, and is kept private", async () => {
  assert.equal(
    (
      await alert.PUT(
        request("api/alert", "PUT", { email: "alice@example.com" }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await alert.PUT(
        request("api/alert", "PUT", { email: "alice at home" }, aliceCookie),
      )
    ).status,
    400,
  );
  const saved = await alert.PUT(
    request("api/alert", "PUT", { email: "Alice@Example.com" }, aliceCookie),
  );
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).search.alert, {
    email: "alice@example.com",
    state: "waiting",
  });
  assert.equal((await data.store().get(aliceId))!.email, "alice@example.com");
  // Saving the form again with the same address keeps her place.
  const again = await join("Alice", "alice@example.com", aliceCookie);
  assert.equal(again.body.search.alert.state, "waiting");
});

test("when a twin joins they see each other, and the waiting listener is queued for an email", async () => {
  const bob = await join("Bob");
  bobCookie = bob.cookie;
  assert.equal(bob.body.search.twins.length, 1);
  assert.equal(bob.body.search.twins[0].profile.name, "Alice");
  assert.equal(
    bob.body.search.twins[0].profile.spotifyUrl,
    "https://open.spotify.com/user/alice",
  );
  // Bob learns nothing about Alice's address.
  assert.equal(bob.text.includes("example.com"), false);
  // Email is not set up here, so the alert waits in the queue.
  assert.equal((await data.store().get(aliceId))!.alert, "queued");
  assert.equal(box.mail.length, 0);

  const alice = await mine(aliceCookie);
  assert.equal(alice.search.twins[0].profile.name, "Bob");
  assert.equal(alice.search.listeners, 1);
  assert.equal(alice.search.alert.state, "waiting");
});

test("once email is set up the queued alert goes out with a link that opens the result", async () => {
  emailOn();
  // Any later save drains the queue.
  await join("Bob", "", bobCookie);
  const sent = box.to("alice@example.com");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Someone matching your Audio Twin just joined");
  assert.match(sent[0].body, /^From: spotifindmytwin <twins@example\.com>/m);
  assert.equal((await data.store().get(aliceId))!.alert, "sent");

  // A second save must not email her again.
  await join("Bob", "", bobCookie);
  assert.equal(box.to("alice@example.com").length, 1);

  const { url, key } = linkIn(sent[0]);
  assert.equal(url, `http://localhost/t/${key}`);
  const opened = await open(key);
  assert.equal(opened.status, 307);
  assert.equal(opened.headers.get("location"), "http://localhost/#twin");
  assert.equal(opened.headers.get("referrer-policy"), "no-referrer");
  const fresh = await mine(cookie(opened));
  assert.equal(fresh.profile.id, aliceId);
  assert.deepEqual(fresh.search.alert, {
    email: "alice@example.com",
    state: "sent",
  });

  const wrong = await open("0".repeat(32));
  assert.equal(wrong.headers.get("location"), "http://localhost/#expired");
  assert.equal(wrong.headers.get("set-cookie"), null);
});

test("an outage keeps the alert queued for later, and a refused address is marked as failed", async () => {
  const carol = await join("Carol", "carol@example.com");
  box.down(true);
  const dana = await join("Dana");
  assert.equal(dana.body.search.twins[0].profile.name, "Carol");
  assert.equal((await data.store().get(carol.id))!.alert, "queued");
  box.down(false);
  await data
    .store()
    .update(carol.id, (current) => ({
      ...current!,
      mail: {
        ...current!.mail,
        alert: { ...current!.mail!.alert!, availableAt: 0 },
      },
    }));
  await join("Dana", "", dana.cookie);
  assert.equal((await data.store().get(carol.id))!.alert, "sent");
  assert.equal(box.to("carol@example.com").length, 1);

  const erin = await join("Erin", "nobody@example.com");
  box.refuse(true);
  await join("Finn");
  box.refuse(false);
  assert.equal((await data.store().get(erin.id))!.alert, "failed");
  assert.equal(box.to("nobody@example.com").length, 0);
  assert.equal((await mine(erin.cookie)).search.alert.state, "failed");
  // Giving an address again asks for another alert.
  const retry = await alert.PUT(
    request("api/alert", "PUT", { email: "erin@example.com" }, erin.cookie),
  );
  assert.deepEqual((await retry.json()).search.alert, {
    email: "erin@example.com",
    state: "waiting",
  });
});

test("been here before: an address gets a link back to its answers, and nothing is given away", async () => {
  const ask = (email: unknown) =>
    back.POST(request("api/link", "POST", { email }));
  assert.equal((await ask("alice")).status, 400);

  // The reply is the same whether or not the address is in the search.
  const unknown = await ask("stranger@example.com");
  const known = await ask(" Alice@Example.com ");
  assert.equal(unknown.status, 200);
  assert.equal(known.status, 200);
  assert.equal(await unknown.text(), await known.text());
  assert.equal(box.to("stranger@example.com").length, 0);

  const [, message] = box.to("alice@example.com");
  assert.equal(message.subject, "Your link back to spotifindmytwin");
  returnKey = linkIn(message).key;
  const opened = await open(returnKey);
  assert.equal(opened.headers.get("location"), "http://localhost/#back");
  // A new browser, signed in by the link, sees the saved answers.
  const fresh = await mine(cookie(opened));
  assert.equal(fresh.profile.id, aliceId);
  assert.equal(fresh.profile.twinClues.city, "Lisbon");
  // The link token itself is not a session cookie.
  assert.deepEqual(await mine(`twin_session=${returnKey}`), {
    profile: null,
    search: null,
  });

  // One address is sent only so many of these an hour.
  await ask("alice@example.com");
  await ask("alice@example.com");
  assert.equal(box.to("alice@example.com").length, 4);
  assert.equal((await ask("alice@example.com")).status, 200);
  assert.equal(box.to("alice@example.com").length, 4);

  // Without email set up, the site says so instead of pretending.
  emailOff();
  assert.equal((await ask("alice@example.com")).status, 503);
  emailOn();
});

test("one address on two sets of answers gets a link to each", async () => {
  await alert.PUT(
    request("api/alert", "PUT", { email: "shared@example.com" }, bobCookie),
  );
  const [erin] = await data.store().byEmail("erin@example.com");
  assert.ok(erin);
  await data.store().update(erin.profile.id, (current) => ({
    ...current!,
    email: "shared@example.com",
  }));
  await back.POST(request("api/link", "POST", { email: "shared@example.com" }));
  const messages = box
    .to("shared@example.com")
    .filter((message) => message.subject.includes("link back"));
  const keys = [
    ...messages
      .map((message) => message.body)
      .join("\n")
      .matchAll(/\/t\/([a-f0-9]{32})/g),
  ].map((found) => found[1]);
  assert.equal(new Set(keys).size, 2);
  const opened = await Promise.all(
    [...new Set(keys)].map(async (key) => mine(cookie(await open(key)))),
  );
  assert.deepEqual(opened.map((body) => body.profile.name).sort(), [
    "Bob",
    "Erin",
  ]);
});

test("removing an email clears it, and removing yourself deletes everything", async () => {
  const cleared = await (
    await alert.DELETE(request("api/alert", "DELETE", undefined, aliceCookie))
  ).json();
  assert.equal(cleared.search.alert, null);
  assert.equal((await data.store().get(aliceId))!.email, "");
  assert.deepEqual(await data.store().byEmail("alice@example.com"), []);

  const removed = await profile.DELETE(
    request("api/profile", "DELETE", undefined, aliceCookie),
  );
  assert.equal(removed.status, 200);
  assert.equal(await data.store().get(aliceId), null);
  // Her cookie and the link she was emailed both stop working.
  assert.equal(
    await data.store().session(server.hash(aliceCookie.split("=")[1])),
    null,
  );
  assert.deepEqual(await mine(aliceCookie), { profile: null, search: null });
  assert.equal(
    (await open(returnKey)).headers.get("location"),
    "http://localhost/#expired",
  );
  const bob = await mine(bobCookie);
  assert.equal(
    bob.search.twins.some(
      (twin: { profile: { id: string } }) => twin.profile.id === aliceId,
    ),
    false,
  );
});
