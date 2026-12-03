import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { emptyProfile, type Profile } from "../src/lib/types";
import { matchProfiles, normalize } from "../src/lib/matching";
import { profileSchema } from "../src/lib/validation";

let directory: string;
let register: typeof import("../src/app/api/auth/register/route");
let login: typeof import("../src/app/api/auth/login/route");
let me: typeof import("../src/app/api/auth/me/route");
let logout: typeof import("../src/app/api/auth/logout/route");
let profile: typeof import("../src/app/api/profile/route");
let matches: typeof import("../src/app/api/matches/route");
let uploads: typeof import("../src/app/api/uploads/route");
let uploadById: typeof import("../src/app/api/uploads/[id]/route");
let account: typeof import("../src/app/api/account/route");
let exportData: typeof import("../src/app/api/account/export/route");
let db: typeof import("../src/lib/db");
let aliceCookie = "";
let bobCookie = "";
let aliceId = "";
let screenshotId = "";
const password = "long-correct-password";
const request = (
  route: string,
  method = "GET",
  body?: unknown,
  cookie = "",
  origin = "http://localhost",
) =>
  new Request(`http://localhost/api/${route}`, {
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
const input = (name: string) => ({
  ...emptyProfile,
  twinClues: { ...emptyProfile.twinClues },
  name,
  age: 24,
  discoverable: true,
  topArtists: ["Björk", "Fred again.."],
  topSongs: ["Hyperballad"],
  genres: ["Electronic"],
  city: name === "Alice" ? "London" : "Lisbon",
  country: name === "Alice" ? "UK" : "Portugal",
});

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "spotify-twin-test-"));
  process.env.DATA_DIR = directory;
  process.env.APP_ORIGIN = "http://localhost";
  [
    register,
    login,
    me,
    logout,
    profile,
    matches,
    uploads,
    uploadById,
    account,
    exportData,
    db,
  ] = await Promise.all([
    import("../src/app/api/auth/register/route"),
    import("../src/app/api/auth/login/route"),
    import("../src/app/api/auth/me/route"),
    import("../src/app/api/auth/logout/route"),
    import("../src/app/api/profile/route"),
    import("../src/app/api/matches/route"),
    import("../src/app/api/uploads/route"),
    import("../src/app/api/uploads/[id]/route"),
    import("../src/app/api/account/route"),
    import("../src/app/api/account/export/route"),
    import("../src/lib/db"),
  ]);
});
after(async () => {
  db.database().close();
  if (directory.startsWith(path.join(tmpdir(), "spotify-twin-test-")))
    await rm(directory, { recursive: true, force: true });
});

test("matching normalizes accents/punctuation, reports evidence, and hides contact by default", () => {
  assert.equal(normalize("  BJÖRK! "), "bjork");
  const source = {
    ...input("Alice"),
    id: "a",
    createdAt: "",
    updatedAt: "",
  } as Profile;
  const candidate = {
    ...input("Bob"),
    id: "b",
    createdAt: "",
    updatedAt: "",
    topArtists: ["bjork", "Fred again"],
    spotifyUrl: "https://open.spotify.com/user/bob",
  } as Profile;
  source.twinClues.city = "Lisbon";
  const result = matchProfiles(source, candidate);
  assert.equal(result.tasteScore, 100);
  assert.equal(result.clueScore, 100);
  assert.equal(result.score, 100);
  assert.equal(result.profile.spotifyUrl, "");
  assert.equal(result.sharedArtists.length, 2);
  assert.ok(result.evidence.includes("Matches your twin's city"));
  assert.equal("twinClues" in result.profile, false);
});

test("validation rejects minors, dangerous links, and empty discovery records", () => {
  assert.equal(
    profileSchema.safeParse({ ...input("Alice"), age: 17 }).success,
    false,
  );
  assert.equal(
    profileSchema.safeParse({
      ...input("Alice"),
      spotifyUrl: "javascript:alert(1)",
    }).success,
    false,
  );
  assert.equal(
    profileSchema.safeParse({
      ...input("Alice"),
      spotifyUrl: "https://open.spotify.com.evil.com/user/a",
    }).success,
    false,
  );
  assert.equal(
    profileSchema.safeParse({ ...input("Alice"), topArtists: [] }).success,
    false,
  );
});

test("unauthenticated users cannot read profiles or matches", async () => {
  assert.equal((await profile.GET(request("profile"))).status, 401);
  assert.equal((await matches.GET(request("matches"))).status, 401);
});

test("registration creates private profiles and hashed passwords/sessions", async () => {
  const response = await register.POST(
    request("auth/register", "POST", {
      name: "Alice",
      email: "Alice@Example.com",
      password,
    }),
  );
  assert.equal(response.status, 201);
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/i);
  aliceCookie = cookie(response);
  aliceId = (await response.json()).user.id;
  const row = db.getUser(aliceId)!;
  assert.equal(row.email, "alice@example.com");
  assert.notEqual(row.password_hash, password);
  assert.equal(db.getProfile(aliceId)!.discoverable, false);
  const sessions = db
    .database()
    .prepare("SELECT token_hash FROM sessions WHERE user_id = ?")
    .all(aliceId) as { token_hash: string }[];
  assert.notEqual(sessions[0].token_hash, aliceCookie.split("=")[1]);
  const other = await register.POST(
    request("auth/register", "POST", {
      name: "Bob",
      email: "bob@example.com",
      password,
    }),
  );
  bobCookie = cookie(other);
});

test("duplicate registration and incorrect password are rejected", async () => {
  assert.equal(
    (
      await register.POST(
        request("auth/register", "POST", {
          name: "Alice",
          email: "alice@example.com",
          password,
        }),
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await login.POST(
        request("auth/login", "POST", {
          email: "alice@example.com",
          password: "incorrect-password",
        }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await login.POST(
        request("auth/login", "POST", {
          email: "absent@example.com",
          password: "incorrect-password",
        }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await login.POST(
        request("auth/login", "POST", { email: "alice@example.com", password }),
      )
    ).status,
    200,
  );
});

test("cross-origin profile changes are rejected without changing saved data", async () => {
  const response = await profile.PUT(
    request(
      "profile",
      "PUT",
      input("Alice"),
      aliceCookie,
      "https://evil.example",
    ),
  );
  assert.equal(response.status, 403);
  assert.equal(db.getProfile(aliceId)!.discoverable, false);
});

test("profile saves persist; only discoverable real peers appear", async () => {
  const alice = {
    ...input("Alice"),
    twinClues: { ...emptyProfile.twinClues, city: "Lisbon" },
  };
  assert.equal(
    (await profile.PUT(request("profile", "PUT", alice, aliceCookie))).status,
    200,
  );
  let result = await (
    await matches.GET(request("matches", "GET", undefined, aliceCookie))
  ).json();
  assert.deepEqual(result.matches, []);
  assert.equal(result.totalProfiles, 0);
  assert.equal(
    (await profile.PUT(request("profile", "PUT", input("Bob"), bobCookie)))
      .status,
    200,
  );
  result = await (
    await matches.GET(request("matches", "GET", undefined, aliceCookie))
  ).json();
  assert.equal(result.matches.length, 1);
  assert.equal(result.totalProfiles, 1);
  assert.equal(result.matches[0].profile.name, "Bob");
  assert.equal(result.matches[0].score, 100);
  assert.equal("email" in result.matches[0].profile, false);
  const saved = await (
    await profile.GET(request("profile", "GET", undefined, aliceCookie))
  ).json();
  assert.equal(saved.profile.twinClues.city, "Lisbon");
});

test("invalid images are rejected and valid screenshots are stored as private sanitized WebP", async () => {
  const invalid = new FormData();
  invalid.append(
    "file",
    new File(["not an image"], "bad.png", { type: "image/png" }),
  );
  let response = await uploads.POST(
    new Request("http://localhost/api/uploads", {
      method: "POST",
      headers: { cookie: aliceCookie, origin: "http://localhost" },
      body: invalid,
    }),
  );
  assert.equal(response.status, 400);
  const bytes = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "#ff0000" },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(bytes)], "wrapped.png", { type: "image/png" }),
  );
  response = await uploads.POST(
    new Request("http://localhost/api/uploads", {
      method: "POST",
      headers: { cookie: aliceCookie, origin: "http://localhost" },
      body: form,
    }),
  );
  assert.equal(response.status, 201);
  screenshotId = (await response.json()).upload.id;
  const own = await uploadById.GET(
    request(`uploads/${screenshotId}`, "GET", undefined, aliceCookie),
    { params: Promise.resolve({ id: screenshotId }) },
  );
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("content-type"), "image/webp");
  const metadata = await sharp(Buffer.from(await own.arrayBuffer())).metadata();
  assert.equal(metadata.exif, undefined);
  const stranger = await uploadById.GET(
    request(`uploads/${screenshotId}`, "GET", undefined, bobCookie),
    { params: Promise.resolve({ id: screenshotId }) },
  );
  assert.equal(stranger.status, 404);
  const unauthorized = await uploadById.DELETE(
    request(`uploads/${screenshotId}`, "DELETE", undefined, bobCookie),
    { params: Promise.resolve({ id: screenshotId }) },
  );
  assert.equal(unauthorized.status, 404);
});

test("concurrent uploads cannot exceed the four-image quota", async () => {
  const bytes = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "#00ff00" },
  })
    .png()
    .toBuffer();
  const responses = await Promise.all(
    Array.from({ length: 5 }, async (_, i) => {
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(bytes)], `test-${i}.png`, {
          type: "image/png",
        }),
      );
      return uploads.POST(
        new Request("http://localhost/api/uploads", {
          method: "POST",
          headers: { cookie: aliceCookie, origin: "http://localhost" },
          body: form,
        }),
      );
    }),
  );
  assert.equal(
    responses.filter((response) => response.status === 201).length,
    3,
  );
  const result = await (
    await uploads.GET(request("uploads", "GET", undefined, aliceCookie))
  ).json();
  assert.equal(result.uploads.length, 4);
});

test("opt-out removes a profile from all results", async () => {
  assert.equal(
    (
      await profile.PUT(
        request(
          "profile",
          "PUT",
          { ...input("Bob"), discoverable: false },
          bobCookie,
        ),
      )
    ).status,
    200,
  );
  const result = await (
    await matches.GET(request("matches", "GET", undefined, aliceCookie))
  ).json();
  assert.deepEqual(result.matches, []);
});

test("export omits credentials; account deletion requires password and destroys its session", async () => {
  const exported = await exportData.GET(
    request("account/export", "GET", undefined, aliceCookie),
  );
  assert.equal(exported.status, 200);
  const text = await exported.text();
  assert.equal(text.includes("password_hash"), false);
  assert.equal(text.includes("token_hash"), false);
  const wrong = await account.DELETE(
    request("account", "DELETE", { password: "wrong" }, aliceCookie),
  );
  assert.equal(wrong.status, 401);
  const deleted = await account.DELETE(
    request("account", "DELETE", { password }, aliceCookie),
  );
  assert.equal(deleted.status, 200);
  assert.equal(db.getUser(aliceId), undefined);
  assert.deepEqual(
    await (
      await me.GET(request("auth/me", "GET", undefined, aliceCookie))
    ).json(),
    { user: null },
  );
  assert.equal(
    (
      await uploadById.GET(
        request(`uploads/${screenshotId}`, "GET", undefined, aliceCookie),
        { params: Promise.resolve({ id: screenshotId }) },
      )
    ).status,
    401,
  );
});

test("sign-out revokes the server-side session", async () => {
  assert.equal(
    (await logout.POST(request("auth/logout", "POST", undefined, bobCookie)))
      .status,
    200,
  );
  assert.deepEqual(
    await (
      await me.GET(request("auth/me", "GET", undefined, bobCookie))
    ).json(),
    { user: null },
  );
});
