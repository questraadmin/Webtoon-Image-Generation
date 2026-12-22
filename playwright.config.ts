import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testMatch: "tests/*.spec.ts",
  workers: 1,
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
  webServer: {
    command: "npm start -- --port 3100",
    url: baseURL,
    // Never the creator's own data.
    env: { MANGA_STUDIO_DATA: process.env.E2E_DATA ??= mkdtempSync(join(tmpdir(), "manga-studio-e2e-")), PLACEHOLDER_DELAY_MS: "600", ENABLE_LIVE_AI: "false" },
  },
});
