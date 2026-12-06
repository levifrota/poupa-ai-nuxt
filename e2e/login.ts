import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * One-time login helper. Opens a visible browser; sign in with a DEDICATED TEST ACCOUNT (never
 * your real data), then the session is saved to e2e/.auth/state.json for the "app" tests.
 *
 *   npm run e2e:login
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const browser = await chromium.launch({
  headless: false,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const context = await browser.newContext();
const page = await context.newPage();

await page.goto(`${baseURL}/login`);
console.log("Sign in with the test account in the opened window...");
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 300_000 });
await page.waitForTimeout(2000);

mkdirSync("e2e/.auth", { recursive: true });
await context.storageState({ path: "e2e/.auth/state.json", indexedDB: true });
await browser.close();
console.log("Saved e2e/.auth/state.json (git-ignored). Do not share this file.");
