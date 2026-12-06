import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { VIEWPORTS, expectNoHorizontalOverflow, seriousViolations } from "./helpers";

// These tests need a saved login of a DEDICATED TEST ACCOUNT: `npm run e2e:login`.
test.skip(!existsSync("e2e/.auth/state.json"), "Run `npm run e2e:login` first to save a test session");

const unique = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function acceptAllCookies(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "poupa-ai-cookie-consent",
      JSON.stringify({
        hasConsented: true,
        preferences: { essential: true, analytics: false, functionality: true },
        consentedAt: new Date().toISOString(),
        policyVersion: "2.0.0",
      })
    );
    // Never auto-start the tour here; the onboarding test starts it on purpose.
    localStorage.setItem("onboarding-completed", "true");
  });
}

async function openTransactionDialog(page: Page) {
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Adicionar transação" }).click();
  await expect(page.getByRole("dialog", { name: "Adicionar transação" })).toBeVisible();
}

async function createTransaction(page: Page, name: string) {
  await openTransactionDialog(page);
  const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
  await dialog.getByLabel("Valor").fill("1234");
  await dialog.getByLabel("Nome").fill(name);
  await dialog.getByRole("combobox", { name: "Categoria" }).click();
  await page.getByRole("option", { name: "Alimentação" }).click();
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function findRow(page: Page, name: string) {
  await page.getByRole("searchbox", { name: "Buscar transações" }).fill(name);
  await expect(page.getByText(name).first()).toBeVisible();
}

/** On phones each transaction is a collapsed card; expand it so its buttons are reachable. */
async function expandIfCard(page: Page, name: string) {
  const toggle = page.getByRole("button", { name: new RegExp(`${name}.*Expandir detalhes`) });
  if (await toggle.count()) await toggle.first().click();
}

test.beforeEach(async ({ page }) => {
  await acceptAllCookies(page);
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

test.describe("transactions: create, edit, delete", () => {
  for (const viewport of [VIEWPORTS[1], VIEWPORTS[3]]) {
    test(`full flow at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const name = unique();
      page.on("dialog", (dialog) => dialog.accept());

      await createTransaction(page, name);
      await findRow(page, name);

      await expandIfCard(page, name);
      await page.getByRole("button", { name: `Editar transação ${name}` }).first().click();
      const edit = page.getByRole("dialog", { name: "Editar transação" });
      await expect(edit).toBeVisible();
      await edit.getByLabel("Nome").fill(`${name}-editada`);
      await edit.getByRole("button", { name: "Salvar alterações" }).click();
      await expect(edit).toBeHidden();
      await findRow(page, `${name}-editada`);

      await expandIfCard(page, `${name}-editada`);
      await page.getByRole("button", { name: `Excluir transação ${name}-editada` }).first().click();
      await expect(page.getByText(`${name}-editada`)).toHaveCount(0);
    });
  }

  test("required fields show inline messages and the dialog stays open", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(dialog.getByText("O nome é obrigatório.")).toBeVisible();
    await expect(dialog.getByText("Escolha a categoria.")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("the date picker preselects today", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: /Mais opções/ }).click();

    const today = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const trigger = dialog.getByRole("button", { name: today });
    await expect(trigger).toBeVisible();

    await trigger.click();
    await expect(page.locator("[data-selected]").first()).toBeVisible();
    await expect(page.locator("[data-selected]").first()).toContainText(String(new Date().getDate()));
  });

  test("filters narrow the list and can be cleared", async ({ page }) => {
    await page.goto("/transactions");
    const search = page.getByRole("searchbox", { name: "Buscar transações" });
    await search.fill("zzz-sem-resultado-zzz");
    await expect(page.getByText("Nenhuma transação encontrada").first()).toBeVisible();
    await page.getByRole("button", { name: /Limpar filtros/ }).click();
    await expect(search).toHaveValue("");
  });

  test("CSV import shows a review step and imports nothing until confirmed", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar CSV" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar transações de um CSV/ });
    const csv = "Data;Nome;Tipo;Categoria;Método de Pagamento;Valor;Tags\n05/08/2026;e2e-csv;Despesa;Alimentação;PIX;10,00;\n";
    await dialog.locator("input[type=file]").setInputFiles({
      name: "teste.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(`\uFEFF${csv}`),
    });
    await expect(dialog.getByRole("button", { name: /Importar \(1\)/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe("settings", () => {
  test("sections are reachable and budgets need an explicit save", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByRole("navigation", { name: "Seções das configurações" })).toBeVisible();
    await page.getByRole("link", { name: "Orçamentos" }).click();
    await expect(page.getByRole("button", { name: "Salvar orçamentos" })).toBeDisabled();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("cookie preferences can be changed after the first choice", async ({ page }) => {
    await page.goto("/settings#privacidade");
    await expect(page.getByRole("heading", { name: "Privacidade e cookies" })).toBeVisible();
    await page.getByRole("switch", { name: "Analytics" }).click();
    await page.getByRole("button", { name: "Salvar preferências" }).click();
    await expect(page.getByText("Preferências salvas.")).toBeVisible();
  });
});

for (const viewport of VIEWPORTS) {
  test(`onboarding stays inside the screen at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/settings");
    await page.getByRole("button", { name: "Refazer Tour" }).click();

    const card = page.locator('[role="dialog"] [role="document"]');
    await expect(card).toBeVisible({ timeout: 15_000 });

    for (let step = 0; step < 30; step++) {
      await page.waitForTimeout(500); // placement animates and may scroll
      const box = await card.boundingBox();
      expect(box, `step ${step + 1}`).not.toBeNull();
      if (box) {
        expect(box.x, `step ${step + 1} left`).toBeGreaterThanOrEqual(0);
        expect(box.y, `step ${step + 1} top`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `step ${step + 1} right`).toBeLessThanOrEqual(viewport.width + 1);
        expect(box.y + box.height, `step ${step + 1} bottom`).toBeLessThanOrEqual(viewport.height + 1);
      }

      const finish = page.getByRole("button", { name: "Concluir tour guiado" });
      if (await finish.count()) {
        await finish.click();
        break;
      }
      await page.getByRole("button", { name: "Ir para o próximo passo" }).click();
    }

    await expect(card).toBeHidden();
  });
}
