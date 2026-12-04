import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { emptyProfile, type Profile } from "../src/lib/types";
import { matchProfiles } from "../src/lib/matching";
import { mailbox, linkIn } from "./mailbox";
import { trustedWorkflow } from "../src/lib/scheduler";
import { twinAlertEmail, spotifyProfileLink } from "../src/lib/email";

delete process.env.FIREBASE_SERVICE_ACCOUNT;
delete process.env.FIRESTORE_EMULATOR_HOST;
process.env.APP_ORIGIN = "http://localhost";
let box: Awaited<ReturnType<typeof mailbox>>;
let lib: typeof import("../src/lib/listeners");
let data: typeof import("../src/lib/store");
let server: typeof import("../src/lib/server");
let links: typeof import("../src/app/t/[key]/route");
let contact: typeof import("../src/app/api/contact/route");
before(async () => {
  box = await mailbox();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(box.port);
  process.env.EMAIL_FROM = "Test <test@example.com>";
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  [lib, data, server, links, contact] = await Promise.all([
    import("../src/lib/listeners"),
    import("../src/lib/store"),
    import("../src/lib/server"),
    import("../src/app/t/[key]/route"),
    import("../src/app/api/contact/route"),
  ]);
});
after(async () => {
  await box.close();
});
const person = (id: string, country: string, city: string): Profile => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
  id,
  name: id,
  spotifyUrl: `https://open.spotify.com/user/${id}`,
  country,
  city,
  age: 27,
  starSign: "Virgo",
  joinedYear: 2012,
  createdAt: "",
  updatedAt: "",
});
const pair = () => {
  const a = person(randomUUID(), "Canada", "Toronto"),
    b = person(randomUUID(), "Portugal", "Lisbon");
  a.twinClues = {
    ...a.twinClues,
    country: b.country,
    city: b.city,
    age: b.age,
    starSign: b.starSign,
  };
  b.twinClues = {
    ...b.twinClues,
    country: a.country,
    city: a.city,
    age: a.age,
    starSign: a.starSign,
  };
  return [a, b];
};
const made = new Set<string>();
async function saved(profile: Profile, email = "") {
  made.add(profile.id);
  return lib.saveListener(profile.id, profile, email);
}
async function clear() {
  for (const id of made) await data.store().remove(id);
  made.clear();
}
async function open(key: string) {
  return links.GET(new Request(`http://localhost/t/${key}`), {
    params: Promise.resolve({ key }),
  });
}
async function device(id: string) {
  const response = await server.startSession(server.json({}), id);
  return response.headers.get("set-cookie")!.split(";")[0];
}
async function act(
  cookie: string,
  action: string,
  targetId?: string,
  origin = "http://localhost",
) {
  return contact.POST(
    new Request("http://localhost/api/contact", {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ action, targetId }),
    }),
  );
}

test("reciprocal age/sign and identical card text cannot manufacture a twin", () => {
  const [a, b] = pair();
  a.twinClues = {
    ...emptyProfile.twinClues,
    age: 27,
    starSign: "Virgo",
    connection: "Lorde Ribs art pop 40",
  };
  b.twinClues = { ...a.twinClues };
  const result = matchProfiles(a, b);
  assert.equal(result.matched, 2);
  assert.equal(result.cluesCompared, 2);
  assert.equal(result.sameConnection, true);
  assert.equal(result.isTwin, false);
});

test("match emails contain only a safe, direct Spotify link and escape candidate names", () => {
  const message = twinAlertEmail("test@example.com", {
    name: '<img src=x onerror="alert(1)">',
    spotifyUrl: 'https://open.spotify.com/user/demo?x="bad"',
  });
  assert.match(message.html, /href="https:\/\/open.spotify.com\/user\/demo"/);
  assert.doesNotMatch(message.html, /<img|\/t\//);
  assert.match(message.html, /&lt;img/);
  for (const url of [
    "javascript:alert(1)",
    "https://open.spotify.com.evil.test/user/a",
    "https://open.spotify.com/artist/a",
    "https://evil@open.spotify.com/user/a",
    "",
  ])
    assert.equal(spotifyProfileLink(url), null);
});

test("a match without a Spotify link waits, then alerts when that link is added", async () => {
  await clear();
  const [a, b] = pair();
  b.spotifyUrl = "";
  const source = await saved(a, `no-link-${a.id}@example.com`);
  await saved(b);
  await lib.searchAndQueue(source);
  await lib.deliverAlerts();
  assert.equal((await data.store().get(a.id))!.alert, "waiting");
  assert.equal(box.to(source.email).length, 0);
  b.spotifyUrl = "https://open.spotify.com/user/demo";
  await lib.searchAndQueue(await saved(b));
  await lib.deliverAlerts();
  assert.equal(box.to(source.email).length, 1);
  assert.match(box.to(source.email)[0].body, /open.spotify.com\/user\/demo/);
  await clear();
});
test("same-country, unknown-country and contradicted-country candidates never qualify", () => {
  const [a, b] = pair();
  assert.equal(matchProfiles(a, b).isTwin, true);
  a.country = b.country;
  b.twinClues.country = a.country;
  assert.equal(matchProfiles(a, b).isTwin, false);
  a.country = "";
  assert.equal(matchProfiles(a, b).isTwin, false);
  a.country = "Canada";
  b.twinClues.country = "Peru";
  assert.equal(matchProfiles(a, b).isTwin, false);
});
test("search includes the 301st candidate, missing age/sign clues, and every qualifying result", async () => {
  await clear();
  const [a, b] = pair();
  a.twinClues = {
    ...emptyProfile.twinClues,
    city: b.city,
    country: b.country,
    joinedYear: 2012,
  };
  b.twinClues = { ...emptyProfile.twinClues };
  const source = await saved(a);
  for (let index = 0; index < 301; index++)
    await saved({ ...b, id: randomUUID(), name: `Candidate ${index}` });
  const found = await lib.searchTwins(source);
  assert.equal(found.twins.length, 301);
  assert.ok(
    found.twins.some((match) => match.profile.name === "Candidate 300"),
  );
  await clear();
});
test("mutual consent requires verification, stays private until acceptance, and can be revoked", async () => {
  const [a, b] = pair();
  const ae = `a-${a.id}@example.com`,
    be = `b-${b.id}@example.com`;
  await saved(a, ae);
  await saved(b, be);
  const ac = await device(a.id),
    bc = await device(b.id);
  assert.equal((await act(ac, "request", b.id)).status, 403);
  assert.equal(
    (await act(ac, "request", b.id, "https://evil.example")).status,
    403,
  );
  assert.equal((await act(ac, "verify")).status, 200);
  const message = box
    .to(ae)
    .find((mail) => mail.subject.includes("Verify your email"))!;
  assert.ok(message);
  await open(linkIn(message).key);
  const ask = await act(ac, "request", b.id);
  assert.equal(ask.status, 200);
  const asked = await ask.json();
  assert.equal(asked.search.twins[0].contact.state, "requested");
  assert.equal(JSON.stringify(asked).includes(be), false);
  let other = await lib.searchTwins((await data.store().get(b.id))!);
  assert.equal(other.twins[0].contact?.state, "incoming");
  assert.equal(JSON.stringify(other).includes(ae), false);
  assert.equal((await act(bc, "accept", a.id)).status, 403);
  const notice = box
    .to(be)
    .find((mail) => mail.subject.includes("connection"))!;
  assert.ok(notice);
  await open(linkIn(notice).key);
  const accepted = await (await act(bc, "accept", a.id)).json();
  assert.equal(accepted.search.twins[0].contact.email, ae);
  assert.equal(
    (await lib.searchTwins((await data.store().get(a.id))!)).twins[0].contact
      ?.email,
    be,
  );
  await act(ac, "revoke", b.id);
  other = await lib.searchTwins((await data.store().get(b.id))!);
  assert.equal(other.twins[0].contact?.state, "closed");
  assert.equal(JSON.stringify(other).includes(ae), false);
  assert.equal((await act(bc, "request", a.id)).status, 409);
  await clear();
});
test("changing email invalidates old links and all previous sharing consents", async () => {
  const [a, b] = pair();
  await saved(a, "old-change@example.com");
  await saved(b, "other-change@example.com");
  const token = await server.createLink(a.id, "return");
  await open(token);
  await data
    .store()
    .update(a.id, (current) => ({ ...current!, contacts: { [b.id]: true } }));
  await lib.setEmail(a.id, "new-change@example.com");
  const listener = (await data.store().get(a.id))!;
  assert.equal(listener.verifiedEmail, "");
  assert.deepEqual(listener.contacts, {});
  assert.equal(
    (await open(token)).headers.get("location"),
    "http://localhost/#expired",
  );
  await clear();
});

test("deletion links require explicit same-origin confirmation and cannot sign in", async () => {
  await clear();
  const [a, b] = pair();
  await saved(a, "remove-test@example.com");
  await saved(b);
  const cookie = await device(a.id);
  const key = await server.createLink(a.id, "remove");
  const normal = await server.createLink(a.id, "return");
  const remove = await import("../src/app/api/remove/route");
  const submit = (
    token: string,
    confirmed: boolean,
    origin = "http://localhost",
  ) =>
    remove.POST(
      new Request("http://localhost/api/remove", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ token, confirmed }),
      }),
    );
  assert.equal((await open(key)).headers.get("set-cookie"), null);
  assert.ok(await data.store().get(a.id));
  assert.equal((await submit(key, false)).status, 400);
  assert.equal((await submit(key, true, "https://evil.example")).status, 403);
  assert.equal((await submit(normal, true)).status, 410);
  assert.ok(await data.store().get(a.id));
  const expired = await server.createLink(a.id, "remove");
  const session = (await data.store().session(server.hash(expired)))!;
  await data.store().putSession(server.hash(expired), {
    ...session,
    expiresAt: Date.now() - 1,
  });
  assert.equal((await submit(expired, true)).status, 410);
  await data
    .store()
    .update(b.id, (current) => ({ ...current!, contacts: { [a.id]: true } }));
  assert.equal((await submit(key, true)).status, 200);
  assert.equal(await data.store().get(a.id), null);
  assert.equal(
    await data.store().session(server.hash(cookie.split("=")[1])),
    null,
  );
  assert.equal(await server.listenerForLink(normal), null);
  assert.equal((await data.store().get(b.id))!.contacts?.[a.id], undefined);
  assert.equal((await submit(key, true)).status, 410);
  await clear();
});

test("a stale deletion email cannot delete a profile after its address changes", async () => {
  const [a] = pair();
  await saved(a, "old-remove@example.com");
  const key = await server.createLink(a.id, "remove");
  await lib.setEmail(a.id, "new-remove@example.com");
  assert.equal(await server.listenerForLink(key), null);
  assert.equal(
    await data.store().remove(a.id, "old-remove@example.com"),
    false,
  );
  assert.ok(await data.store().get(a.id));
  await clear();
});
test("expired worker claims recover independently; concurrent workers send only one message", async () => {
  const [a, b] = pair();
  const email = `lease-${a.id}@example.com`;
  const source = await saved(a, email);
  await saved(b);
  await lib.searchAndQueue(source);
  await data.store().update(a.id, (current) => ({
    ...current!,
    mail: {
      alert: {
        ...current!.mail!.alert!,
        state: "sending",
        leaseUntil: Date.now() - 1,
        leaseId: "dead-worker",
      },
    },
  }));
  await Promise.all([lib.deliverAlerts(), lib.deliverAlerts()]);
  assert.equal(box.to(email).length, 1);
  assert.equal((await data.store().get(a.id))!.alert, "sent");
  await clear();
});
test("SMTP outage backs off and retries without another save; deleted matches cancel stale alerts", async () => {
  const [a, b] = pair();
  const email = `retry-${a.id}@example.com`;
  const source = await saved(a, email);
  await saved(b);
  await lib.searchAndQueue(source);
  box.down(true);
  await lib.deliverAlerts();
  box.down(false);
  let waiting = (await data.store().get(a.id))!;
  assert.equal(waiting.alert, "queued");
  assert.equal(waiting.mail?.alert?.state, "queued");
  assert.ok(waiting.mail!.alert!.availableAt > Date.now());
  await lib.deliverAlerts();
  assert.equal(box.to(email).length, 0);
  await data.store().update(a.id, (current) => ({
    ...current!,
    mail: { alert: { ...current!.mail!.alert!, availableAt: 0 } },
  }));
  await lib.deliverAlerts();
  assert.equal(box.to(email).length, 1);
  await lib.setEmail(a.id, `stale-${a.id}@example.com`);
  waiting = (await data.store().get(a.id))!;
  await lib.searchAndQueue(waiting);
  await data.store().remove(b.id);
  await lib.deliverAlerts();
  assert.equal(box.to(`stale-${a.id}@example.com`).length, 0);
  assert.equal((await data.store().get(a.id))!.alert, "waiting");
  await clear();
});
test("an outage does not use up the alerts an address is allowed in a day", async () => {
  const [a, b] = pair();
  const email = `outage-${a.id}@example.com`;
  const source = await saved(a, email);
  await saved(b);
  await lib.searchAndQueue(source);
  const due = () =>
    data.store().update(a.id, (current) => ({
      ...current!,
      mail: { alert: { ...current!.mail!.alert!, availableAt: 0 } },
    }));
  // More failed attempts than the two alerts a day an address may be sent.
  box.down(true);
  for (let attempt = 0; attempt < 3; attempt++) {
    await due();
    await lib.deliverAlerts();
  }
  box.down(false);
  assert.equal(box.to(email).length, 0);
  await due();
  await lib.deliverAlerts();
  assert.equal(box.to(email).length, 1);
  assert.equal((await data.store().get(a.id))!.alert, "sent");
  await clear();
});
test("retry endpoint rejects unauthenticated callers and untrusted workflow claims", async () => {
  const cron = await import("../src/app/api/cron/alerts/route");
  assert.equal(
    (await cron.GET(new Request("http://localhost/api/cron/alerts"))).status,
    401,
  );
  assert.equal(
    (
      await cron.GET(
        new Request("http://localhost/api/cron/alerts", {
          headers: { authorization: "Bearer fake" },
        }),
      )
    ).status,
    401,
  );
  const claims = {
    repository_id: "1481492971",
    repository_owner_id: "83146873",
    repository: "a-coder4/spotify-twin",
    ref: "refs/heads/main",
    workflow_ref:
      "a-coder4/spotify-twin/.github/workflows/retry-alerts.yml@refs/heads/main",
    event_name: "schedule",
  };
  assert.equal(trustedWorkflow(claims), true);
  for (const bad of [
    { repository_id: "1" },
    { repository_owner_id: "1" },
    { ref: "refs/pull/1/merge" },
    { event_name: "pull_request" },
    { workflow_ref: "different" },
  ])
    assert.equal(trustedWorkflow({ ...claims, ...bad }), false);
});
