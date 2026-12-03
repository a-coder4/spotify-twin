import { defineConfig, devices } from "@playwright/test";
import { E2E_MAIL_PORT } from "./tests/mailbox";

const port = 3100;
export default defineConfig({
  testDir: "./tests",
  testMatch: "e2e.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    actionTimeout: 15_000,
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Headless Chromium has no GPU; this lets the WebGL backdrop render in software.
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        deviceScaleFactor: 1,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      APP_ORIGIN: `http://localhost:${port}`,
      // Blank on purpose, so a key in .env.local is ignored: these tests keep
      // their answers in the dev server's memory and never touch a real database.
      FIREBASE_SERVICE_ACCOUNT: "",
      // Email goes to the mailbox the test opens itself (tests/mailbox.ts).
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(E2E_MAIL_PORT),
      SMTP_USER: "",
      EMAIL_FROM: "spotifindmytwin <twins@example.com>",
    },
  },
});
