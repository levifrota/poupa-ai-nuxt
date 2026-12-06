import { expect, test } from "@playwright/test";
import {
  VIEWPORTS,
  deleteTransactionByName,
  createTransaction,
  expectNoHorizontalOverflow,
  requireSession,
  seriousViolations,
  startApp,
  uniqueName,
} from "./helpers";

requireSession();

test.beforeEach(async ({ page }) => {
  await startApp(page);
});

for (const viewport of VIEWPORTS) {
  test.describe(`dashboard at ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("renders the summary without horizontal scroll or serious a11y issues", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("group", { name: /Resultado do período/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Gastos no período" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(await seriousViolations(page)).toEqual([]);
    });

    test("navigation exposes the current page", async ({ page }) => {
      await page.goto("/transactions");
      const nav = viewport.width < 768 ? "Navegação principal" : "Navegação do site";
      await expect(
        page.getByRole("navigation", { name: nav }).getByRole("link", { name: /Navegar para Transações/ })
      ).toHaveAttribute("aria-current", "page");
    });
  });
}

test.describe("dashboard features", () => {
  test("all widgets are present", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Adicionar transação", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Gastos por categoria" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Últimas Transações" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Contas", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Metas de Economia" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver todas as transações" })).toHaveAttribute("href", "/transactions");
  });

  test("the period selector shows the current month and is operable", async ({ page }) => {
    await page.goto("/");
    const now = new Date();
    const trigger = page.getByRole("button", { name: /Seletor de período/ });
    await expect(trigger).toContainText(String(now.getFullYear()));
    await trigger.click();
    await expect(page.getByRole("dialog", { name: "Seletor de período" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Seletor de período" })).toBeHidden();
  });

  test("a new expense appears in the summary, chart table and recent list", async ({ page }) => {
    const name = uniqueName("dash");
    await createTransaction(page, { name, cents: "5000", category: "Transporte" });
    try {
      await page.goto("/");
      await expect(page.getByText(name).first()).toBeVisible();

      const group = page.getByRole("group", { name: /^Despesas:/ });
      await expect(group).toBeVisible();

      await page.getByRole("button", { name: "Ver como tabela" }).click();
      await expect(page.getByRole("table", { name: /Gastos/ })).toBeVisible();
      await page.getByRole("button", { name: "Ver gráfico" }).click();
      await expect(page.getByRole("img", { name: /Gastos .*total de/ })).toBeVisible();
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("the add-transaction button opens the dialog from the dashboard", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Adicionar transação", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Adicionar transação" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("dialog", { name: "Adicionar transação" })).toBeHidden();
  });

  test("the voice entry button is present", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /transação por voz|Parar gravação/ })).toBeVisible();
  });
});

test.describe("AI report", () => {
  test("generates a report through the server route and sanitizes the output", async ({ page }) => {
    let authorization: string | undefined;
    await page.route("**/api/ai/report", async (route) => {
      authorization = route.request().headers().authorization;
      await route.fulfill({
        json: { report: "## Resumo do mês\n\nVocê gastou pouco.\n\n<img src=x onerror=\"window.__xss=1\">" },
      });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "Relatório IA, abrir diálogo" }).click();
    const dialog = page.getByRole("dialog", { name: "Relatório IA" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Gerar novo relatório de IA" }).click();

    await expect(dialog.getByText("Você gastou pouco.")).toBeVisible();
    expect(authorization).toMatch(/^Bearer .+/);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(dialog.getByRole("button", { name: "Baixar relatório em PDF" })).toBeVisible();
  });

  test("shows rate-limit and server errors as text", async ({ page }) => {
    await page.route("**/api/ai/report", (route) =>
      route.fulfill({ status: 429, json: { statusMessage: "Limite atingido" } })
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Relatório IA, abrir diálogo" }).click();
    const dialog = page.getByRole("dialog", { name: "Relatório IA" });
    await dialog.getByRole("button", { name: "Gerar novo relatório de IA" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Limite de relatórios atingido");
  });

  test("the report dialog is keyboard friendly", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Relatório IA, abrir diálogo" }).click();
    await expect(page.getByRole("dialog", { name: "Relatório IA" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Relatório IA" })).toBeHidden();
  });
});
