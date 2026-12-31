import { defineConfig } from "@playwright/test";
/** The same journeys as the installed app, in the one-page build. Run `npm run build` here first. */
export default defineConfig({
  testDir: "../tests", testMatch: "journey.spec.ts", grepInvert: /refusal/, outputDir: "../test-results/web", workers: 3, fullyParallel: true, timeout: 90000, expect: { timeout: 8000 },
  use: { baseURL: "http://127.0.0.1:3110", viewport: { width: 1440, height: 900 }, actionTimeout: 10000, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  webServer: { command: "python3 -m http.server 3110 --bind 127.0.0.1 --directory dist", url: "http://127.0.0.1:3110" },
});
