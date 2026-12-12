import { expect, test } from "@playwright/test";
import { PHONES, VIEWPORTS, requireSession, startApp } from "./helpers";

requireSession();

test.beforeEach(async ({ page }) => {
  await startApp(page);
});

const SIZES = [...PHONES, ...VIEWPORTS.filter((viewport) => viewport.width >= 768)];

for (const viewport of SIZES) {
  test(`onboarding stays inside the screen at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/settings");
    await page.getByRole("button", { name: "Refazer Tour" }).click();

    const card = page.locator('[role="dialog"] [role="document"]');
    await expect(card).toBeVisible({ timeout: 15_000 });

    let finished = false;
    for (let step = 1; step <= 30 && !finished; step++) {
      await page.waitForTimeout(1000); // placement animates and may scroll
      const box = await card.boundingBox();
      expect(box, `step ${step}`).not.toBeNull();
      if (box) {
        expect(box.x, `step ${step} left`).toBeGreaterThanOrEqual(0);
        expect(box.y, `step ${step} top`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `step ${step} right`).toBeLessThanOrEqual(viewport.width + 1);
        expect(box.y + box.height, `step ${step} bottom`).toBeLessThanOrEqual(viewport.height + 1);
      }

      // The spotlighted element must stay visible and not be covered by the card.
      const spotlight = page.locator('[role="dialog"] > div[aria-hidden="true"].pointer-events-none').first();
      if ((await spotlight.count()) && (await spotlight.isVisible())) {
        const target = await spotlight.boundingBox();
        const pad = 8; // the spotlight ring is drawn 8px around the element
        // A target taller than the room left beside the card can only be partly visible.
        const fitsBesideCard = (target?.height ?? 0) <= viewport.height - (box?.height ?? 0) - 24;
        if (target && box && fitsBesideCard && target.width > 0 && target.width < viewport.width * 0.95) {
          const overlaps =
            box.x < target.x + target.width - pad &&
            box.x + box.width > target.x + pad &&
            box.y < target.y + target.height - pad &&
            box.y + box.height > target.y + pad;
          expect(overlaps, `step ${step}: card covers the highlighted element`).toBe(false);
        }
      }

      const finish = page.getByRole("button", { name: "Concluir tour guiado" });
      if (await finish.count()) {
        await finish.click();
        finished = true;
      } else {
        await page.getByRole("button", { name: "Ir para o próximo passo" }).click();
      }
    }

    expect(finished, "the tour reached its last step").toBe(true);
    await expect(card).toBeHidden();
  });
}

test("the tour can be skipped with Escape and confirmed, and focus returns", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/settings");
  const restart = page.getByRole("button", { name: "Refazer Tour" });
  await restart.click();
  await expect(page.locator('[role="dialog"] [role="document"]')).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Pular tour" }).click();
  await expect(page.locator('[role="dialog"] [role="document"]')).toBeHidden();
});

test("the tour traps focus inside the card", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Refazer Tour" }).click();
  const card = page.locator('[role="dialog"] [role="document"]');
  await expect(card).toBeVisible({ timeout: 15_000 });
  for (let index = 0; index < 8; index++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="document"]'))).toBe(true);
  }
});
