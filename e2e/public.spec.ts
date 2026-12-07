import { expect, test } from "@playwright/test";
import { THEMES, VIEWPORTS, expectNoHorizontalOverflow, prepare, seriousViolations } from "./helpers";

const PUBLIC_PAGES = [
  { path: "/login", heading: "Acesse sua conta" },
  { path: "/register", heading: /conta/i },
  { path: "/forgot-password", heading: /senha/i },
  { path: "/privacidade", heading: "Política de Privacidade" },
  { path: "/termos", heading: "Termos de Uso" },
];

for (const viewport of VIEWPORTS) {
  test.describe(`public pages at ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const { path, heading } of PUBLIC_PAGES) {
      test(`${path} renders without horizontal scroll`, async ({ page }) => {
        await prepare(page);
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      });
    }
  });
}

for (const theme of THEMES) {
  test(`login has no serious accessibility violations in the ${theme} theme`, async ({ page }) => {
    await prepare(page, theme);
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Acesse sua conta" })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
}

test("each public page has its own descriptive title (WCAG 2.4.2)", async ({ page }) => {
  await prepare(page);
  const titles: string[] = [];
  for (const { path } of PUBLIC_PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    titles.push(await page.title());
  }
  expect(new Set(titles).size).toBe(PUBLIC_PAGES.length);
  for (const title of titles) expect(title).toMatch(/Poupa\.ai$/);
});

test("route changes are announced to screen readers", async ({ page }) => {
  await prepare(page);
  await page.goto("/login");
  await expect(page.locator("#__nuxt-route-announcer, .nuxt-route-announcer, [aria-live][role='alert']").first()).toBeAttached();
});

test("legal pages have no serious accessibility violations", async ({ page }) => {
  await prepare(page);
  for (const path of ["/privacidade", "/termos"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await seriousViolations(page), path).toEqual([]);
  }
});

test("privacy policy lists the real data flows and keeps placeholders visible", async ({ page }) => {
  await prepare(page);
  await page.goto("/privacidade");
  for (const text of ["Google Gemini API", "open.er-api.com", "Telegram", "Google Analytics"]) {
    await expect(page.getByText(text).first()).toBeVisible();
  }
  await expect(page.locator("mark").first()).toBeVisible();
});

test.describe("cookie banner", () => {
  test("is announced, keyboard operable and remembers the choice", async ({ page }) => {
    await page.goto("/login");
    const banner = page.getByRole("region", { name: "Consentimento de cookies" });
    await expect(banner).toBeVisible();
    expect(await seriousViolations(page, { exclude: [] })).toEqual([]);

    await banner.getByRole("button", { name: "Apenas essenciais" }).click();
    await expect(banner).toBeHidden();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("poupa-ai-cookie-consent") ?? "{}"));
    expect(stored.preferences).toMatchObject({ analytics: false, functionality: false });
    expect(stored.policyVersion).toBe("2.0.0");

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Acesse sua conta" })).toBeVisible();
    await expect(banner).toBeHidden();
  });

  test("an outdated policy version asks for consent again", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "poupa-ai-cookie-consent",
        JSON.stringify({
          hasConsented: true,
          preferences: { essential: true, analytics: true, functionality: true },
          consentedAt: new Date().toISOString(),
          policyVersion: "1.0.0",
        })
      );
    });
    await page.goto("/login");
    await expect(page.getByRole("region", { name: "Consentimento de cookies" })).toBeVisible();
  });

  test("works on a 320px screen without covering the whole page", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/login");
    const banner = page.getByRole("region", { name: "Consentimento de cookies" });
    await expect(banner).toBeVisible();
    const box = await banner.boundingBox();
    expect(box?.height ?? 0).toBeLessThan(640 * 0.6);
  });
});

test("unauthenticated visitors are sent to login", async ({ page }) => {
  await prepare(page);
  await page.goto("/transactions");
  await expect(page).toHaveURL(/\/login/);
});
