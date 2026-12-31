import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testMatch: "tests/*.spec.ts",
  workers: 3,
  timeout: 90_000,
  use: {
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    actionTimeout: 10_000,
    baseURL,
    serviceWorkers: "block",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  // Three separate studios, so the suites can run side by side: the plain helper with grey blocks, and the simulated one on a computer and on a phone.
  projects: [{ name: "plain", testMatch: "tests/studio.spec.ts" }, { name: "simulated", testMatch: "tests/journey.spec.ts", grepInvert: /on a phone/, use: { baseURL: "http://127.0.0.1:3101" } }, { name: "simulated-phone", testMatch: "tests/journey.spec.ts", grep: /on a phone/, use: { baseURL: "http://127.0.0.1:3102" } }],
  webServer: [{
    command: "npm start -- --port 3100",
    url: baseURL,
    // Never the creator's own data.
    env: { MANGA_STUDIO_DATA: process.env.E2E_DATA ??= mkdtempSync(join(tmpdir(), "manga-studio-e2e-")), PLACEHOLDER_DELAY_MS: "600", ENABLE_LIVE_AI: "false", MANGA_STUDIO_PARTNER: "offline", MANGA_STUDIO_PICTURES: "blocks" },
  }, {
    command: "npm start -- --port 3101",
    url: "http://127.0.0.1:3101",
    env: { MANGA_STUDIO_DATA: process.env.E2E_DATA_2 ??= mkdtempSync(join(tmpdir(), "manga-studio-sim-")), PLACEHOLDER_DELAY_MS: "300", ENABLE_LIVE_AI: "false" },
  }, {
    command: "npm start -- --port 3102",
    url: "http://127.0.0.1:3102",
    env: { MANGA_STUDIO_DATA: process.env.E2E_DATA_3 ??= mkdtempSync(join(tmpdir(), "manga-studio-phone-")), PLACEHOLDER_DELAY_MS: "300", ENABLE_LIVE_AI: "false" },
  }],
});
