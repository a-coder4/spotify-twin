import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { emptyProfile } from "../src/lib/types";

const password = "E2E-test-only-passphrase-2026";
const baseURL = "http://localhost:3100";
const reviewDir = path.join(process.cwd(), ".impeccable", "review");

async function removeAccount(request: APIRequestContext) {
  await request
    .delete("/api/account", {
      data: { password },
      headers: { Origin: baseURL },
    })
    .catch(() => {});
}

test("landing page is usable on desktop and mobile", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your music has a soulmate." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Find my Spotify twin", exact: true }),
  ).toHaveAttribute("href", "/join");
  await page.getByText("Who can see my screenshots?", { exact: true }).click();
  await expect(
    page.getByText("Only you. Original screenshots are private.", {
      exact: false,
    }),
  ).toBeVisible();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(fits, "page must not scroll horizontally").toBe(true);
  await page.getByText("Who can see my screenshots?", { exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({
    path: path.join(reviewDir, `${testInfo.project.name}.png`),
    fullPage: true,
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});

test("sign up, upload, read, match, edit visibility, export and delete", async ({
  page,
  playwright,
}, testInfo) => {
  const suffix = `${Date.now()}-${testInfo.project.name}`;
  const email = `listener-a-${suffix}@example.test`;
  const other = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL },
  });
  const otherName = `Listener B ${testInfo.project.name}`;
  let otherExists = false;
  try {
    await page.goto("/join");
    await page
      .getByLabel("Display name", { exact: true })
      .fill(`Listener A ${testInfo.project.name}`);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Create my account", exact: true })
      .click();
    await expect(page).toHaveURL(/\/profile$/);
    await page.getByLabel("Your age", { exact: true }).fill("27");
    await page.getByLabel("Your city", { exact: true }).fill("London");
    await page
      .getByLabel("Your country", { exact: true })
      .fill("United Kingdom");
    await page
      .getByRole("combobox", { name: "Your star sign", exact: true })
      .selectOption("Virgo");
    await page
      .getByRole("combobox", { name: "You listen most in the…", exact: true })
      .selectOption("morning");
    await page
      .getByLabel("Year you joined Spotify", { exact: true })
      .fill("2016");
    await page.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-profile.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "Save & continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Your year, on record." }),
    ).toBeVisible();

    const image = await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1100"><rect width="100%" height="100%" fill="white"/><g fill="black" font-family="Arial" font-size="46"><text x="70" y="90">Top Artists</text><text x="70" y="170">1. Frank Ocean</text><text x="70" y="250">2. SZA</text><text x="70" y="370">Top Songs</text><text x="70" y="450">1. Pink + White</text><text x="70" y="530">2. Good Days</text><text x="70" y="650">Top Genres</text><text x="70" y="730">1. R&amp;B</text><text x="70" y="850">48,321 minutes listened</text></g></svg>`,
      ),
    )
      .png()
      .toBuffer();
    await page
      .getByLabel("Upload Wrapped screenshots", { exact: true })
      .setInputFiles({
        name: "wrapped-test.png",
        mimeType: "image/png",
        buffer: image,
      });
    await expect(
      page.getByText("wrapped-test.png", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Read text", exact: true }).click();
    await expect(
      page.getByLabel("Review the extracted text", { exact: true }),
    ).toBeVisible({ timeout: 100_000 });
    await expect(
      page.getByLabel("Review the extracted text", { exact: true }),
    ).toHaveValue(/Frank Ocean/);
    await page
      .getByRole("button", { name: "Apply recognized details", exact: true })
      .click();
    await expect(page.getByLabel("Top artists", { exact: true })).toHaveValue(
      /Frank Ocean/,
    );
    // Correcting recognition is part of the real workflow; saved values must follow the user.
    await page
      .getByLabel("Top artists", { exact: true })
      .fill("Frank Ocean\nSZA");
    await page
      .getByLabel("Top songs", { exact: true })
      .fill("Pink + White\nGood Days");
    await page.getByLabel("Top genres", { exact: true }).fill("R&B");
    await page.getByLabel("Minutes listened", { exact: true }).fill("48321");
    await page
      .getByRole("button", { name: "Save & continue", exact: true })
      .click();
    await page.getByLabel("Twin’s city", { exact: true }).fill("Toronto");
    await page.getByLabel("Twin’s country", { exact: true }).fill("Canada");
    await page.getByLabel("Twin’s age", { exact: true }).fill("24");
    await page
      .getByRole("combobox", { name: "Twin’s star sign", exact: true })
      .selectOption("Gemini");
    await page
      .getByRole("combobox", { name: "Twin’s listening time", exact: true })
      .selectOption("evening");
    await page
      .getByLabel("Year your twin joined Spotify", { exact: true })
      .fill("2018");
    await page
      .getByLabel("The song your twin gave you", { exact: true })
      .fill("Good Days");
    await page.getByRole("checkbox", { name: /Put me on the map/ }).check();

    const registered = await other.post("/api/auth/register", {
      data: {
        name: otherName,
        email: `listener-b-${suffix}@example.test`,
        password,
      },
    });
    expect(registered.status()).toBe(201);
    otherExists = true;
    const savedOther = await other.put("/api/profile", {
      data: {
        ...emptyProfile,
        name: otherName,
        age: 24,
        city: "Toronto",
        country: "Canada",
        starSign: "Gemini",
        listeningTime: "evening",
        joinedYear: 2018,
        topArtists: ["Frank Ocean", "SZA"],
        topSongs: ["Pink + White", "Good Days"],
        genres: ["R&B"],
        minutes: 48321,
        discoverable: true,
        spotifyUrl: "https://open.spotify.com/user/should-remain-private",
        shareContact: false,
        twinClues: {
          city: "London",
          country: "United Kingdom",
          age: 27,
          starSign: "Virgo",
          listeningTime: "morning",
          joinedYear: 2016,
          song: "Pink + White",
        },
      },
    });
    expect(savedOther.ok()).toBe(true);
    await page
      .getByRole("button", { name: "Save & find my twin", exact: true })
      .click();
    await expect(page).toHaveURL(/\/matches$/);
    await expect(
      page.getByRole("heading", { name: otherName, exact: true }),
    ).toBeVisible();
    const matches = await (await page.request.get("/api/matches")).json();
    const result = matches.matches.find(
      (match: { profile: { name: string } }) =>
        match.profile.name === otherName,
    );
    expect(result.tasteScore).toBe(100);
    expect(result.clueScore).toBe(100);
    expect(result.profile.spotifyUrl).toBe("");
    expect(result.profile.email).toBeUndefined();
    await page.screenshot({
      path: path.join(reviewDir, `${testInfo.project.name}-matches.png`),
      fullPage: true,
      animations: "disabled",
    });

    const saved = await (await page.request.get("/api/profile")).json();
    expect(saved.profile.topArtists).toEqual(["Frank Ocean", "SZA"]);
    expect(saved.profile.minutes).toBe(48321);
    expect(saved.uploads).toHaveLength(1);
    const privateImage = saved.uploads[0].url;
    expect((await other.get(privateImage)).status()).toBe(404);
    const exportResponse = await page.request.get("/api/account/export");
    expect(exportResponse.ok()).toBe(true);
    expect(exportResponse.headers()["content-disposition"]).toContain(
      "attachment",
    );

    await page.getByRole("link", { name: "Your profile", exact: true }).click();
    await page.getByRole("button", { name: /Your twin’s clues/ }).click();
    await page.getByRole("checkbox", { name: /Put me on the map/ }).uncheck();
    await page
      .getByRole("button", { name: "Save & find my twin", exact: true })
      .click();
    await expect(page).toHaveURL(/\/matches$/);
    const hiddenMatches = await (await other.get("/api/matches")).json();
    expect(
      hiddenMatches.matches.some(
        (match: { profile: { id: string } }) =>
          match.profile.id === saved.profile.id,
      ),
    ).toBe(false);

    await page.getByRole("link", { name: "Your profile", exact: true }).click();
    await page.getByText("Privacy & account controls", { exact: true }).click();
    await page.getByText("Delete my account", { exact: true }).click();
    await page
      .getByLabel("Confirm your password", { exact: true })
      .fill(password);
    await page
      .getByRole("button", {
        name: "Permanently delete my account",
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(`${baseURL}/`);
    expect((await page.request.get("/api/profile")).status()).toBe(401);
    expect((await page.request.get(privateImage)).status()).toBe(401);
  } finally {
    await removeAccount(page.request);
    if (otherExists) await removeAccount(other);
    await other.dispose();
  }
});
