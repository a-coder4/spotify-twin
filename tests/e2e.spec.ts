import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { emptyProfile } from "../src/lib/types";
import { E2E_MAIL_PORT, linkIn, mailbox } from "./mailbox";

const baseURL = "http://localhost:3100";
const reviewDir = path.join(process.cwd(), ".impeccable", "review");

// The dev server sends its email here, so the tests can follow the links in it.
let inbox: Awaited<ReturnType<typeof mailbox>>;
test.beforeAll(async () => {
  inbox = await mailbox(E2E_MAIL_PORT);
});
test.afterAll(() => inbox.close());

async function removeListener(request: APIRequestContext) {
  await request
    .delete("/api/profile", { headers: { Origin: baseURL } })
    .catch(() => {});
}

test("one dark page with no login, a flowing backdrop and floating parts", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Find my twin" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "spotifindmytwin home" }),
  ).toHaveCount(2);
  await expect(page.getByText(/log in|sign up|how it works/i)).toHaveCount(0);
  await expect(page.locator("details")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Start with my Wrapped/ }),
  ).toHaveAttribute("href", "#start");
  // The whole flow is on this page: all three steps are already here.
  for (const step of [
    "Drop in your twin.",
    "This is you.",
    "Leave a way to reach you.",
  ])
    await expect(page.getByRole("heading", { name: step })).toBeVisible();
  // Screenshots or typing: an "or" sits between the drop zone and the boxes.
  await expect(page.locator(".or")).toHaveText("or");
  for (const group of [
    "My Audio Twin",
    "From your twin’s library",
    "How we’re connected",
  ])
    await expect(page.getByRole("group", { name: group })).toBeVisible();
  await expect(page.getByLabel(/top (artists|songs|genres)/i)).toHaveCount(0);
  await expect(page.getByLabel(/instagram/i)).toHaveCount(0);
  await expect(page.getByLabel(/mobile|phone/i)).toHaveCount(0);
  // A browser with nothing saved is offered the way back in, by email.
  const door = page.locator(".door");
  await expect(
    door.getByRole("heading", { name: "Been here before?" }),
  ).toBeVisible();
  await expect(door.getByLabel("The email you left")).toBeVisible();
  await expect(
    page.locator("#start").getByLabel("Your email", { exact: true }),
  ).toHaveAttribute("type", "email");
  // Only age, star sign and the consent tick are needed to search.
  expect(
    await page
      .locator("#start :required")
      .evaluateAll((fields) =>
        fields.map((field) => field.getAttribute("aria-label") ?? "consent"),
      ),
  ).toEqual(["Your age", "Your star sign", "consent"]);
  // Both countries are picked from a list.
  for (const label of ["Twin’s country", "Your country"])
    await expect(
      page.getByRole("combobox", { name: label, exact: true }),
    ).toContainText("Norway");
  // The button stands alone under the form, centred.
  await expect(
    page.locator("#start").getByText(/no Spotify login/i),
  ).toHaveCount(0);
  const offCentre = await page.evaluate(() => {
    const middle = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const button = document.querySelector(".submit-row .button")!;
    return Math.abs(middle(button) - middle(button.closest(".card")!));
  });
  expect(offCentre, "Find my twin should be centred").toBeLessThan(1.5);
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
  ).toBe("dark");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
    "page must not scroll horizontally",
  ).toBe(true);

  // Components bob: follow one for a moment and it should have moved.
  const travel = await page.evaluate(async () => {
    const card = document.querySelector(".hero-card")!;
    const seen: number[] = [];
    for (let sample = 0; sample < 12; sample++) {
      seen.push(card.getBoundingClientRect().top);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return Math.max(...seen) - Math.min(...seen);
  });
  expect(travel, "floating components should drift").toBeGreaterThan(0.2);
  expect(travel, "but only slightly").toBeLessThan(14);

  await page.evaluate(() => document.fonts.ready);
  await mkdir(reviewDir, { recursive: true });
  for (const [name, part] of [
    ["door", door],
    ["reach", page.locator("#start > section").last()],
  ] as const)
    await part.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-${name}.png`),
      animations: "disabled",
    });
  await page.screenshot({
    path: path.join(reviewDir, `${testInfo.project.name}.png`),
    animations: "disabled",
  });

  // The backdrop is drawn live: with the content hidden, two frames still differ.
  expect(
    await page.evaluate(
      () => document.querySelector<HTMLCanvasElement>("canvas.heat")!.width,
    ),
    "the WebGL backdrop should have sized its own canvas",
  ).not.toBe(300);
  await page.addStyleTag({ content: ".page { visibility: hidden; }" });
  const first = await page.screenshot();
  await page.waitForTimeout(1500);
  expect(
    first.equals(await page.screenshot()),
    "the blobs should keep flowing",
  ).toBe(false);
  expect(errors).toEqual([]);
});

test("the old account pages are gone", async ({ page }) => {
  for (const route of ["/login", "/join", "/profile", "/matches"]) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(404);
  }
  await expect(
    page.getByRole("heading", { name: "Lost the signal" }),
  ).toBeVisible();
});

test("an open page checks for news every few minutes, and not while nobody is looking", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  const saved = await page.request.put(`${baseURL}/api/profile`, {
    headers: { Origin: baseURL },
    data: { ...emptyProfile, age: 33, starSign: "Leo", consent: true },
  });
  expect(saved.ok()).toBe(true);
  let checks = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/profile"
    )
      checks++;
  });
  const seen = (state: "visible" | "hidden") =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", {
        value,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  try {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Not here yet" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    const loaded = checks;
    // With no connection request waiting, the first check is five minutes off.
    await page.clock.fastForward("04:50");
    expect(checks).toBe(loaded);
    await page.clock.fastForward("00:20");
    await expect.poll(() => checks).toBe(loaded + 1);
    await page.waitForLoadState("networkidle");
    // A tab in the background does not check at all...
    await seen("hidden");
    await page.clock.fastForward("12:00");
    expect(checks).toBe(loaded + 1);
    // ...and catches up as soon as its reader is back.
    await seen("visible");
    await expect.poll(() => checks).toBe(loaded + 2);
    await page.waitForLoadState("networkidle");
    // Coming straight back again is not worth another search.
    await seen("hidden");
    await seen("visible");
    await page.clock.fastForward("00:30");
    expect(checks).toBe(loaded + 2);
  } finally {
    await removeListener(page.request);
  }
});

test("two listeners verify, request, accept and revoke email sharing", async ({
  page,
  browser,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  const emailA = `connect-a-${suffix}@example.com`,
    emailB = `connect-b-${suffix}@example.com`;
  const contextB = await browser.newContext({
    viewport: page.viewportSize()!,
    reducedMotion: "reduce",
  });
  const pageB = await contextB.newPage();
  const detailsA = {
    country: "Canada",
    city: "Toronto",
    age: 29,
    starSign: "Gemini",
  };
  const detailsB = {
    country: "Portugal",
    city: "Lisbon",
    age: 31,
    starSign: "Libra",
  };
  const save = async (
    request: APIRequestContext,
    name: string,
    own: typeof detailsA,
    twin: typeof detailsA,
    email: string,
  ) => {
    const response = await request.put(`${baseURL}/api/profile`, {
      headers: { Origin: baseURL },
      data: {
        ...emptyProfile,
        ...own,
        name,
        email,
        twinClues: { ...emptyProfile.twinClues, ...twin },
        consent: true,
      },
    });
    expect(response.ok()).toBe(true);
  };
  try {
    await save(page.request, "Listener A", detailsA, detailsB, emailA);
    await save(pageB.request, "Listener B", detailsB, detailsA, emailB);
    for (const [current, email] of [
      [page, emailA],
      [pageB, emailB],
    ] as const) {
      await current.goto(baseURL);
      await current.getByRole("button", { name: "Verify my email" }).click();
      await expect(
        current.locator(".connect-controls").getByRole("status"),
      ).toContainText("Open the link in your inbox");
      await expect
        .poll(
          () =>
            inbox
              .to(email)
              .filter((message) =>
                message.subject.includes("Verify your email"),
              ).length,
        )
        .toBe(1);
      const mail = inbox
        .to(email)
        .find((message) => message.subject.includes("Verify your email"))!;
      await current.goto(linkIn(mail).url);
      await expect(
        current.getByRole("button", { name: "Ask to share emails" }),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: "Ask to share emails" }).click();
    await expect(
      page.getByText("Request saved. Waiting for them to agree."),
    ).toBeVisible();
    expect(await page.locator(".connect-controls").innerText()).not.toContain(
      emailB,
    );
    await pageB
      .getByRole("button", { name: "Check again", exact: true })
      .click();
    await expect(pageB.getByText("They want to connect.")).toBeVisible();
    await pageB.getByRole("button", { name: "Accept & share emails" }).click();
    await expect(pageB.getByRole("link", { name: emailA })).toHaveAttribute(
      "href",
      `mailto:${emailA}`,
    );
    await page
      .getByRole("button", { name: "Check again", exact: true })
      .click();
    await expect(page.getByRole("link", { name: emailB })).toBeVisible();
    await page.locator(".connect-controls").screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-connected.png`),
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Revoke email sharing" }).click();
    await expect(page.locator(".connect-controls")).toContainText(
      "This connection is closed.",
    );
    await pageB
      .getByRole("button", { name: "Check again", exact: true })
      .click();
    await expect(pageB.getByRole("link", { name: emailA })).toHaveCount(0);
  } finally {
    await removeListener(page.request);
    await removeListener(pageB.request);
    await contextB.close();
  }
});

// Stand-ins for the three screens Wrapped shows about an Audio Twin, laid out
// like the real ones: light type on black, the twin's details in two columns.
const card = (body: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600"><rect width="100%" height="100%" fill="#121212"/><g fill="#c8f560" font-family="Arial" text-anchor="middle">${body}</g></svg>`,
    ),
  )
    .png()
    .toBuffer();
const line = (x: number, y: number, size: number, text: string, bold = false) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${bold ? "bold" : "normal"}">${text}</text>`;
const connection =
  "We both jump from Frank Ocean to Solange without missing a beat. We both have Indie Pop as a top genre. We each played Motion Sickness by Phoebe Bridgers more than 40 times.";
const twinCards = () =>
  Promise.all([
    card(
      line(450, 460, 44, "My Audio Twin", true) +
        line(450, 565, 30, "Located close to:") +
        line(450, 640, 56, "Toronto, Canada", true) +
        line(255, 745, 30, "Age") +
        line(645, 745, 30, "Star sign") +
        line(255, 805, 44, "24", true) +
        line(645, 805, 44, "Gemini", true) +
        line(255, 890, 30, "Usually listens") +
        line(645, 890, 30, "Joined Spotify") +
        line(255, 950, 44, "Evening", true) +
        line(645, 950, 44, "June", true) +
        line(645, 1000, 44, "2018", true) +
        line(600, 1540, 34, "SPOTIFY.COM/WRAPPED", true),
    ),
    card(
      line(450, 400, 46, "From your", true) +
        line(450, 455, 46, "twin’s library", true) +
        `<rect x="200" y="530" width="500" height="500" fill="#2a3a5c"/>` +
        line(450, 1125, 46, "Good Days", true) +
        line(450, 1185, 32, "SZA") +
        line(450, 1255, 30, "They’ve played it 25 times. We think you might") +
        line(450, 1295, 30, "like it too."),
    ),
    card(
      line(450, 255, 44, "How We’re Connected", true) +
        line(450, 1030, 29, "We both jump from Frank Ocean to Solange") +
        line(450, 1070, 29, "without missing a beat.") +
        line(
          450,
          1140,
          29,
          "We both have Indie Pop as a top genre. We each played",
        ) +
        line(
          450,
          1180,
          29,
          "Motion Sickness by Phoebe Bridgers more than 40 times.",
        ) +
        line(600, 1540, 34, "SPOTIFY.COM/WRAPPED", true),
    ),
  ]);

test("screenshots fill every twin box; then search, ask for an email, meet a twin, and come back to leave", async ({
  page,
  playwright,
  browser,
}, testInfo) => {
  const mine = `Listener A ${testInfo.project.name}`;
  const address = `listener.a.${testInfo.project.name}@example.com`;
  const mail = (subject: RegExp) =>
    inbox.to(address).filter((message) => subject.test(message.subject));
  const other = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL },
  });
  const box = (label: string) => page.getByLabel(label, { exact: true });
  try {
    // Playwright only clicks things that have stopped moving, and here nothing
    // ever does. Motion has its own test above; this one runs with it reduced.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    // Something typed by hand is the person's own; a screenshot must not replace it.
    await box("Twin’s country").selectOption("Brazil");
    // Recognition runs in the browser; nothing is uploaded.
    const uploads: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") uploads.push(request.url());
    });
    const [twin, song, connected] = await twinCards();
    await box("Add twin screenshots").setInputFiles(
      [twin, song, connected].map((buffer, index) => ({
        name: `twin-${index + 1}.png`,
        mimeType: "image/png",
        buffer,
      })),
    );
    await expect(page.getByText("twin-3.png", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Found your “How we’re connected” card/),
    ).toBeVisible({ timeout: 150_000 });
    await expect(
      page.getByText(/Found your Audio Twin card and filled in 6 boxes/),
    ).toBeVisible();
    await expect(
      page.getByText(/Found your twin’s song and filled in 3 boxes/),
    ).toBeVisible();
    expect(uploads, "screenshots must stay on the device").toEqual([]);

    // Every box about the twin is filled in from the three screens.
    await expect(box("Twin’s city")).toHaveValue("Toronto");
    await expect(box("Twin’s age")).toHaveValue("24");
    await expect(box("Twin’s star sign")).toHaveValue("Gemini");
    await expect(box("Twin usually listens")).toHaveValue("evening");
    await expect(box("Twin joined Spotify: month")).toHaveValue("6");
    await expect(box("Twin joined Spotify: year")).toHaveValue("2018");
    await expect(box("Song title")).toHaveValue("Good Days");
    await expect(box("Song artist")).toHaveValue("SZA");
    await expect(box("Times they’ve played it")).toHaveValue("25");
    await expect(box("What that screen says")).toHaveValue(connection);
    await expect(page.locator("#start label.read")).toHaveCount(10);
    // ...except the one typed by hand, and everything the person says about themselves.
    await expect(box("Twin’s country")).toHaveValue("Brazil");
    for (const own of [
      "Display name",
      "Your age",
      "Your city",
      "Your country",
      "Your star sign",
    ])
      await expect(box(own)).toHaveValue("");
    // Correcting a box makes it the person's own.
    await box("Twin’s country").selectOption("Canada");
    await box("Song title").fill("Good Days (Live)");
    await expect(page.locator("#start label.read")).toHaveCount(9);

    await box("Display name").fill(mine);
    await box("Your age").fill("27");
    await box("Your city").fill("London");
    await box("Your country").selectOption("United Kingdom");
    await box("Your star sign").selectOption("Virgo");
    await box("You usually listen in the…").selectOption("morning");
    await box("You joined Spotify: month").selectOption("3");
    await box("You joined Spotify: year").fill("2016");
    await box("Spotify profile link").fill(
      "https://open.spotify.com/user/listener.a",
    );
    await page.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-form.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Find my twin", exact: true })
      .click();

    // Nobody fits the description yet, so the page says so and offers an email.
    await expect(
      page.getByRole("heading", { name: "Not here yet" }),
    ).toBeVisible();
    await expect(page.getByText(/No strong clue match yet/)).toBeVisible();
    // Saved, so this browser no longer needs the way back in.
    await expect(page.locator(".door")).toHaveCount(0);
    const alertEmail = box("Email for your alert");
    await alertEmail.fill("listener@nowhere");
    await page.getByRole("button", { name: "Notify me", exact: true }).click();
    await expect(page.locator("#twin").getByRole("alert")).toContainText(
      "name@example.com",
    );
    await alertEmail.fill(address);
    await page.getByRole("button", { name: "Notify me", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "You’re on the list." }),
    ).toBeVisible();
    await expect(page.getByText(`We’ll try to email ${address}`)).toBeVisible();
    // The same address now sits in the form, where it can be changed.
    await expect(box("Your email")).toHaveValue(address);
    await page.locator("#twin").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-no-twin.png`),
      animations: "disabled",
    });

    // No login: the same browser simply comes back to its answers.
    await page.reload();
    await expect(box("Display name")).toHaveValue(mine);
    await expect(box("Twin’s city")).toHaveValue("Toronto");
    await expect(box("Song title")).toHaveValue("Good Days (Live)");
    await expect(box("Your email")).toHaveValue(address);
    await expect(
      page.getByRole("heading", { name: "You’re on the list." }),
    ).toBeVisible();

    const joined = await other.put("/api/profile", {
      data: {
        ...emptyProfile,
        // A name is optional; this listener leaves it out.
        age: 24,
        city: "Toronto",
        country: "Canada",
        starSign: "Gemini",
        listeningTime: "evening",
        joinedMonth: 6,
        joinedYear: 2018,
        spotifyUrl: "https://open.spotify.com/user/listener.b",
        twinClues: {
          city: "London",
          country: "United Kingdom",
          age: 27,
          starSign: "Virgo",
          listeningTime: "morning",
          joinedMonth: 3,
          joinedYear: 2016,
          song: "Hyperballad",
          songArtist: "Björk",
          songPlays: 40,
          connection,
        },
        consent: true,
      },
    });
    expect(joined.ok()).toBe(true);
    const theirSearch = (await joined.text()) as string;
    expect(JSON.parse(theirSearch).search.twins[0].profile.name).toBe(mine);
    expect(theirSearch, "a twin never sees the email address").not.toContain(
      "@example.com",
    );

    await page
      .getByRole("button", { name: "Check again", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Mystery listener", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Possible Audio Twin")).toBeVisible();
    await expect(
      page.getByText(
        "Your connection cards have similar wording (supporting context only)",
      ),
    ).toBeVisible();
    // What their Wrapped says about their twin, so this listener can tell it is them.
    await expect(page.locator(".proof")).toContainText(
      "Their Wrapped says their twin has played Hyperballad by Björk 40 times. Sound like you?",
    );
    await expect(
      page.getByRole("link", { name: /Spotify profile/ }),
    ).toHaveAttribute("href", "https://open.spotify.com/user/listener.b");
    const saved = await (await page.request.get("/api/profile")).json();
    expect(saved.profile.twinClues).toEqual({
      city: "Toronto",
      country: "Canada",
      age: 24,
      starSign: "Gemini",
      listeningTime: "evening",
      joinedMonth: 6,
      joinedYear: 2018,
      song: "Good Days (Live)",
      songArtist: "SZA",
      songPlays: 25,
      connection,
    });
    expect(saved.search.twins[0].score).toBe(100);
    expect(saved.search.twins[0].matched).toBe(7);
    expect(saved.search.twins[0].sameConnection).toBe(true);
    await page.locator("#twin").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-twin.png`),
      animations: "disabled",
    });

    // Match alerts take the recipient directly to their candidate's Spotify.
    await expect.poll(() => mail(/just joined/).length).toBe(1);
    expect(mail(/just joined/)[0].body).toContain(
      "https://open.spotify.com/user/listener.b",
    );
    expect(mail(/just joined/)[0].body).not.toContain("http://localhost");

    // Later, on a device with no memory of them: the email they left gets them
    // back to their answers, where they can change them or leave the search.
    const later = await browser.newContext({
      reducedMotion: "reduce",
      viewport: page.viewportSize()!,
    });
    try {
      const fresh = await later.newPage();
      await fresh.goto("/");
      const door = fresh.locator(".door");
      await fresh.getByLabel("The email you left").fill(address);
      await door.getByRole("button", { name: "Email me a link" }).click();
      await expect(door.getByRole("status")).toContainText(
        "If that address is in the search, a link is on its way.",
      );
      await expect.poll(() => mail(/Delete myself/).length).toBe(1);
      const { url } = linkIn(mail(/Delete myself/)[0]);
      expect(mail(/Delete myself/)[0].body).not.toContain("Open my answers");
      await fresh.goto(url);
      await expect(
        fresh.getByRole("heading", {
          name: "Delete yourself from the search?",
        }),
      ).toBeVisible();
      // Opening and cancelling never deletes or grants a session.
      expect(
        (await (await fresh.request.get("/api/profile")).json()).profile,
      ).toBeNull();
      expect(
        (await (await page.request.get("/api/profile")).json()).profile.name,
      ).toBe(mine);
      await fresh
        .getByRole("button", { name: "Keep me in the search" })
        .click();
      await expect(fresh.getByRole("status")).toContainText(
        "Nothing was deleted",
      );
      expect(
        (await (await page.request.get("/api/profile")).json()).profile.name,
      ).toBe(mine);
      await fresh.goto(url);
      await fresh.screenshot({
        path: path.join(reviewDir, `${testInfo.project.name}-remove.png`),
        animations: "disabled",
      });
      expect(
        await fresh.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await fresh.getByRole("button", { name: "Yes, delete me" }).click();
      await expect(fresh.getByRole("status")).toContainText(
        "have been deleted",
      );
      expect(
        (await (await page.request.get("/api/profile")).json()).profile,
      ).toBeNull();
      await fresh.reload();
      await expect(
        fresh.getByRole("heading", {
          name: "This link is no longer available.",
        }),
      ).toBeVisible();
    } finally {
      await later.close();
    }

    // Removed everywhere: the first browser has nothing left either, and the
    // other listener no longer has a twin.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Been here before?" }),
    ).toBeVisible();
    await expect(box("Display name")).toHaveValue("");
    const afterwards = await (await other.get("/api/profile")).json();
    expect(afterwards.search.twins).toEqual([]);

    // Leaving also works from under the result, in the browser that joined.
    await box("Your age").fill("52");
    await box("Your star sign").selectOption("Taurus");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Find my twin", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Not here yet" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Remove me from the search" })
      .click();
    await page
      .getByRole("button", { name: "Yes, remove me", exact: true })
      .click();
    await expect(page.getByText(/You’re out of the search/)).toBeVisible();
    await expect(box("Your age")).toHaveValue("");
    expect(await (await page.request.get("/api/profile")).json()).toEqual({
      profile: null,
      search: null,
    });
  } finally {
    await removeListener(page.request);
    await removeListener(other);
    await other.dispose();
  }
});
