import { expect, test, type Page } from "@playwright/test";
import {
  PHONES,
  expectNoHorizontalOverflow,
  openTransactionDialog,
  requireSession,
  seriousViolations,
  startApp,
} from "./helpers";

requireSession();

const PAGES = [
  { name: "dashboard", path: "/" },
  { name: "transactions", path: "/transactions" },
  { name: "settings", path: "/settings" },
];

/** Visible interactive elements smaller than 40px in either direction (44px is the target). */
async function smallTargets(page: Page) {
  return page.evaluate(() => {
    const selector =
      "a[href], button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, [role=button], [role=combobox], [role=menuitem]";
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => {
        if (element.closest(".sr-only") || element.classList.contains("sr-only")) return false;
        if (element.closest("nuxt-devtools-frame, #nuxt-devtools-container")) return false;
        // Hidden native <select> mirrors rendered by the Select component.
        if (element.tagName === "SELECT" && (element.getAttribute("aria-hidden") === "true" || element.getBoundingClientRect().width <= 1)) return false;
        // Switches are 44x24: above the WCAG 2.2 AA minimum of 24x24 and a common pattern.
        if (element.getAttribute("role") === "switch") return false;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (rect.width === 0 || rect.height === 0 || style.visibility === "hidden") return false;
        // Links inside running text follow WCAG 2.2 "inline" exception.
        if (element.tagName === "A" && element.closest("p, li") && getComputedStyle(element).display === "inline") return false;
        return rect.height < 40 || rect.width < 40;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const label = (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40);
        return `${element.tagName.toLowerCase()} "${label}" ${Math.round(rect.width)}x${Math.round(rect.height)}`;
      });
  });
}

for (const phone of PHONES) {
  test.describe(`smartphone ${phone.name}`, () => {
    test.use({
      viewport: { width: phone.width, height: phone.height },
      hasTouch: true,
      isMobile: true,
    });

    test.beforeEach(async ({ page }) => {
      await startApp(page);
    });

    for (const { name, path } of PAGES) {
      test(`${name}: no horizontal scroll, no serious a11y issues, comfortable tap targets`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        // Let widgets finish loading (Firestore never reaches "networkidle").
        await page.waitForTimeout(2500);
        await expectNoHorizontalOverflow(page);
        expect(await seriousViolations(page)).toEqual([]);
        expect(await smallTargets(page)).toEqual([]);
      });
    }

    test("bottom navigation stays at the bottom, reaches every page and marks the current one", async ({ page }) => {
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Navegação principal" });
      await expect(nav).toBeVisible();

      const box = await nav.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThanOrEqual(phone.height - 2);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);

      await nav.getByRole("link", { name: "Navegar para Transações" }).tap();
      await expect(page).toHaveURL(/\/transactions/);
      await expect(nav.getByRole("link", { name: "Navegar para Transações" })).toHaveAttribute("aria-current", "page");

      await nav.getByRole("link", { name: "Navegar para Configurações" }).tap();
      await expect(page).toHaveURL(/\/settings/);

      await nav.getByRole("link", { name: "Navegar para o Painel" }).tap();
      await expect(page).toHaveURL(/\/$/);
    });

    test("content is never hidden behind the bottom navigation", async ({ page }) => {
      await page.goto("/settings");
      await page.getByRole("button", { name: "Refazer Tour" }).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const nav = await page.getByRole("navigation", { name: "Navegação principal" }).boundingBox();
      const last = await page.getByRole("button", { name: "Refazer Tour" }).boundingBox();
      expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThanOrEqual((nav?.y ?? 0) + 1);
    });

    test("the user menu opens above the bottom navigation", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("menuitem", { name: "Menu do usuário" }).tap();
      const item = page.getByRole("menuitem", { name: "Gerenciar Perfil" });
      await expect(item).toBeVisible();
      await expect(item).toBeInViewport();
    });

    test("the add-transaction dialog fits and its buttons stay reachable", async ({ page }) => {
      await openTransactionDialog(page);
      const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
      const submit = dialog.getByRole("button", { name: "Adicionar", exact: true });

      let box = await dialog.boundingBox();
      expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(phone.height + 1);
      await expect(submit).toBeInViewport();

      await dialog.getByRole("button", { name: /Mais opções/ }).tap();
      box = await dialog.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(phone.height + 1);
      await expect(submit).toBeInViewport();
      expect(await smallTargets(page)).toEqual([]);
    });

    test("the amount field opens a numeric keyboard", async ({ page }) => {
      await openTransactionDialog(page);
      const amount = page.getByRole("dialog", { name: "Adicionar transação" }).getByLabel("Valor");
      await expect(amount).toHaveAttribute("inputmode", "numeric");
    });

    test("large text still fits without horizontal scroll", async ({ page }) => {
      await page.context().addCookies([{ name: "fontSize", value: "large", url: "http://localhost:3000" }]);
      for (const { path } of PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    });

    test("every theme keeps the dashboard free of serious a11y issues", async ({ page, context }) => {
      for (const theme of ["light", "dark", "high-contrast", "protanopia", "deuteranopia", "tritanopia", "colorblind"]) {
        await context.addCookies([{ name: "theme", value: theme, url: "http://localhost:3000" }]);
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await seriousViolations(page), theme).toEqual([]);
      }
    });
  });
}

test.describe("landscape phone", () => {
  test.use({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });

  test("the add dialog scrolls inside the screen", async ({ page }) => {
    await startApp(page);
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    const box = await dialog.boundingBox();
    expect((box?.y ?? -1) + (box?.height ?? 0)).toBeLessThanOrEqual(361);
    await dialog.getByRole("button", { name: "Adicionar", exact: true }).scrollIntoViewIfNeeded();
    await expect(dialog.getByRole("button", { name: "Adicionar", exact: true })).toBeInViewport();
  });
});

test.describe("slow and offline networks", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("the dashboard shows a readable state when the report service is down", async ({ page }) => {
    await startApp(page);
    await page.route("**/api/ai/report", (route) => route.abort());
    await page.goto("/");
    await page.getByRole("button", { name: "Relatório IA, abrir diálogo" }).click();
    const dialog = page.getByRole("dialog", { name: "Relatório IA" });
    await dialog.getByRole("button", { name: "Gerar Relatório" }).click();
    await expect(dialog.getByRole("alert")).toContainText(/Não foi possível/);
  });
});
