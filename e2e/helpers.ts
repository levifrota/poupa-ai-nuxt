import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

export const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 640 },
  { name: "mobile-375", width: 375, height: 667 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

export const THEMES = ["light", "dark", "high-contrast", "deuteranopia"] as const;

/** Stores the cookie choice and theme before the app boots, so banners and themes are deterministic. */
export async function prepare(page: Page, theme: string = "light") {
  await page.addInitScript(
    ({ theme: selected }) => {
      localStorage.setItem(
        "poupa-ai-cookie-consent",
        JSON.stringify({
          hasConsented: true,
          preferences: { essential: true, analytics: false, functionality: false },
          consentedAt: new Date().toISOString(),
          policyVersion: "2.0.0",
        })
      );
      document.cookie = `theme=${selected}; path=/`;
    },
    { theme }
  );
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 1) throw new Error(`Page overflows horizontally by ${overflow}px`);
}

/** WCAG 2.2 A/AA scan. Returns serious and critical violations only. */
export async function seriousViolations(page: Page, options: { exclude?: string[] } = {}) {
  let builder = new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // The Nuxt dev overlay is not part of the app.
    .exclude("nuxt-devtools-frame")
    .exclude("#nuxt-devtools-container");
  for (const selector of options.exclude ?? []) builder = builder.exclude(selector);

  const { violations } = await builder.analyze();
  return violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
    }));
}
