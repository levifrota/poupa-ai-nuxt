import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

export const AUTH_STATE = "e2e/.auth/state.json";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    // System Chromium avoids downloading browsers; override with PLAYWRIGHT_CHROMIUM_PATH.
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH ?? "/usr/bin/chromium",
      args: ["--no-sandbox"],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "public", testMatch: /public\.spec\.ts/ },
    {
      // Needs a saved login: run `npm run e2e:login` once (see e2e/login.ts).
      name: "app",
      testMatch: /app-.*\.spec\.ts/,
      use: { storageState: existsSync(AUTH_STATE) ? AUTH_STATE : undefined },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 3000",
    url: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
