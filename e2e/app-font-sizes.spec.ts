import { expect, test, type Page } from "@playwright/test";
import {
  PHONES,
  createTransaction,
  deleteTransactionByName,
  expectNoHorizontalOverflow,
  openTransactionDialog,
  requireSession,
  searchTransactions,
  seriousViolations,
  startApp,
  uniqueName,
} from "./helpers";

requireSession();

const FONT_SIZES = [
  { value: "small", rootPx: 14 },
  { value: "medium", rootPx: 16 },
  { value: "large", rootPx: 18 },
] as const;

const PAGES = ["/", "/transactions", "/settings"];

// The narrowest phones are where larger text breaks first.
const NARROW_PHONES = PHONES.slice(0, 2);

for (const phone of NARROW_PHONES) {
  for (const size of FONT_SIZES) {
    test.describe(`smartphone ${phone.name}, ${size.value} text`, () => {
      test.use({
        viewport: { width: phone.width, height: phone.height },
        hasTouch: true,
        isMobile: true,
      });

      test.beforeEach(async ({ page }) => {
        await startApp(page, { fontSize: size.value });
      });

      test("the text size is applied once (rem scales, rules do not compound)", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const sizes = await page.evaluate(() => {
          const px = (element: Element | null) => (element ? parseFloat(getComputedStyle(element).fontSize) : 0);
          const label = document.querySelector('nav[aria-label="Navegação principal"] a[aria-label="Navegar para o Painel"] > span:last-child');
          return { root: px(document.documentElement), label: px(label) };
        });
        expect(sizes.root).toBe(size.rootPx);
        // The nav label is `text-xs` (0.75rem): it must follow the root size, not be overridden by global rules.
        expect(sizes.label).toBeCloseTo(size.rootPx * 0.75, 1);
      });

      test("the bottom navigation shows every label whole, on one line, inside the screen", async ({ page }) => {
        await page.goto("/");
        const nav = page.getByRole("navigation", { name: "Navegação principal" });
        await expect(nav).toBeVisible();

        const items = await nav.evaluate((element) =>
          [...element.querySelectorAll<HTMLElement>("a > span:last-child, button > span:last-child")].map((label) => {
            const rect = label.getBoundingClientRect();
            const lineHeight = parseFloat(getComputedStyle(label).lineHeight);
            return {
              text: label.textContent?.trim() ?? "",
              left: rect.left,
              right: rect.right,
              clipped: label.scrollWidth > label.clientWidth + 1,
              lines: Math.round(rect.height / lineHeight),
            };
          })
        );

        expect(items.map((item) => item.text)).toEqual(["Painel", "Transações", "Configurações", "Usuário"]);
        for (const item of items) {
          expect(item.left, `${item.text} left edge`).toBeGreaterThanOrEqual(0);
          expect(item.right, `${item.text} right edge`).toBeLessThanOrEqual(phone.width);
          expect(item.clipped, `${item.text} clipped`).toBe(false);
          expect(item.lines, `${item.text} lines`).toBe(1);
        }

        // Labels of neighbouring items must not touch each other.
        const gaps = items.slice(1).map((item, index) => item.left - items[index].right);
        for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(0);
      });

      for (const path of PAGES) {
        test(`${path}: no horizontal scroll and no serious a11y issues`, async ({ page }) => {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await page.waitForTimeout(2000);
          await expectNoHorizontalOverflow(page);
          expect(await seriousViolations(page)).toEqual([]);
        });
      }

      test("the add-transaction dialog fits and its buttons stay reachable", async ({ page }) => {
        await openTransactionDialog(page);
        const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
        const submit = dialog.getByRole("button", { name: "Adicionar", exact: true });

        const box = await dialog.boundingBox();
        expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(phone.height + 1);
        expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(phone.width + 1);
        await expect(submit).toBeInViewport();

        // The three type options sit side by side; their labels must not spill out of the dialog.
        const overflowing = await dialog.evaluate((element) => {
          const dialogRect = element.getBoundingClientRect();
          return [...element.querySelectorAll<HTMLElement>("button, label, input")]
            .filter((control) => {
              const rect = control.getBoundingClientRect();
              return rect.width > 0 && (rect.right > dialogRect.right + 1 || rect.left < dialogRect.left - 1);
            })
            .map((control) => control.textContent?.trim() || control.getAttribute("aria-label") || control.tagName);
        });
        expect(overflowing).toEqual([]);
      });
    });
  }
}

for (const phone of NARROW_PHONES) {
  test.describe(`smartphone ${phone.name}, OpenDyslexic at large text`, () => {
    test.use({
      viewport: { width: phone.width, height: phone.height },
      hasTouch: true,
      isMobile: true,
    });

    test.beforeEach(async ({ page }) => {
      await startApp(page, { fontSize: "large", fontFamily: "open-dyslexic" });
    });

    /** Wide content makes the phone grow its layout viewport: the page then scrolls sideways and the sticky nav drifts off screen. */
    async function expectLayoutFitsScreen(page: Page) {
      await expectNoHorizontalOverflow(page);
      expect(await page.evaluate(() => window.innerWidth), "layout viewport width").toBe(phone.width);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const nav = await page.getByRole("navigation", { name: "Navegação principal" }).boundingBox();
      expect((nav?.y ?? 0) + (nav?.height ?? 0), "bottom nav bottom edge").toBeLessThanOrEqual(phone.height + 1);
      expect(nav?.y ?? 0, "bottom nav top edge").toBeGreaterThan(phone.height / 2);
    }

    for (const path of PAGES) {
      test(`${path}: the page does not scroll sideways and scrolls down to the end`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForTimeout(2500);
        await expectLayoutFitsScreen(page);

        const scrolled = await page.evaluate(() => window.scrollY);
        expect(scrolled, "vertical scroll position after scrolling to the end").toBeGreaterThan(0);
      });
    }

    test("a long unbroken transaction name wraps instead of widening the page", async ({ page }) => {
      const name = `${uniqueName("longo")}-${"x".repeat(30)}`;
      await createTransaction(page, { name });
      try {
        await page.goto("/transactions");
        await searchTransactions(page, name);
        await expect(page.getByText(name).first()).toBeVisible();
        await expectLayoutFitsScreen(page);
      } finally {
        await deleteTransactionByName(page, name);
      }
    });
  });
}
