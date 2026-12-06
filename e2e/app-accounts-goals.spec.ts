import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalOverflow, requireSession, seriousViolations, startApp, uniqueName, VIEWPORTS } from "./helpers";

requireSession();

test.beforeEach(async ({ page }) => {
  await startApp(page);
});

const accounts = (page: Page) => page.getByRole("list", { name: "Saldo por conta" });
const goals = (page: Page) => page.getByRole("list", { name: "Metas de economia" });

test.describe("accounts", () => {
  test("create, edit and delete an account", async ({ page }) => {
    const name = uniqueName("conta");
    await page.goto("/");

    await page.getByRole("button", { name: "Nova conta" }).click();
    const create = page.getByRole("dialog", { name: "Nova Conta" });
    await create.getByLabel("Nome").fill(name);
    await create.getByRole("combobox", { name: "Tipo" }).click();
    await page.getByRole("option", { name: "Conta corrente" }).click();
    await create.getByRole("button", { name: "Adicionar" }).click();
    await expect(create).toBeHidden();
    await expect(accounts(page).getByText(name)).toBeVisible();

    await page.getByRole("button", { name: `Editar ${name}` }).click();
    const edit = page.getByRole("dialog", { name: "Editar Conta" });
    await edit.getByLabel("Nome").fill(`${name}-nova`);
    await edit.getByRole("button", { name: "Atualizar" }).click();
    await expect(edit).toBeHidden();
    await expect(accounts(page).getByText(`${name}-nova`)).toBeVisible();

    await page.getByRole("button", { name: `Excluir ${name}-nova` }).click();
    await expect(page.getByText(`${name}-nova`)).toHaveCount(0);
  });

  test("an account needs a name", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Nova conta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nova Conta" });
    await dialog.getByRole("button", { name: "Adicionar" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
  });

  test("a transaction linked to an account changes that account balance", async ({ page }) => {
    const account = uniqueName("saldo");
    const transaction = uniqueName("gasto");
    await page.goto("/");
    await page.getByRole("button", { name: "Nova conta" }).click();
    const create = page.getByRole("dialog", { name: "Nova Conta" });
    await create.getByLabel("Nome").fill(account);
    await create.getByRole("combobox", { name: "Tipo" }).click();
    await page.getByRole("option", { name: "Dinheiro" }).click();
    await create.getByRole("button", { name: "Adicionar" }).click();
    await expect(accounts(page).getByText(account)).toBeVisible();

    try {
      await page.getByRole("button", { name: "Adicionar transação", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
      await dialog.getByLabel("Valor").fill("1234");
      await dialog.getByLabel("Nome").fill(transaction);
      await dialog.getByRole("combobox", { name: "Categoria" }).click();
      await page.getByRole("option", { name: "Alimentação" }).click();
      await dialog.getByRole("button", { name: /Mais opções/ }).click();
      await dialog.getByRole("combobox", { name: "Conta" }).click();
      await page.getByRole("option", { name: account }).click();
      await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
      await expect(dialog).toBeHidden();

      await page.reload();
      await expect(accounts(page).getByRole("listitem", { name: new RegExp(`${account}.*saldo .*12,34`) })).toBeVisible();
    } finally {
      await page.goto("/transactions");
      await page.getByRole("searchbox", { name: "Buscar transações" }).fill(transaction);
      const card = page.getByRole("button", { name: new RegExp(`${transaction}.*Expandir detalhes`) });
      if (await card.count()) await card.first().click();
      await page.getByRole("button", { name: `Excluir transação ${transaction}` }).first().click();
      await page.goto("/");
      await page.getByRole("button", { name: `Excluir ${account}` }).click();
    }
  });
});

test.describe("savings goals", () => {
  test("create, change progress and delete a goal", async ({ page }) => {
    const name = uniqueName("meta");
    await page.goto("/");

    await page.getByRole("button", { name: "Nova meta" }).click();
    const create = page.getByRole("dialog", { name: "Nova Meta de Economia" });
    await create.getByLabel("Nome").fill(name);
    await create.getByLabel("Valor da meta").fill("50000");
    await create.getByLabel("Valor já guardado").fill("10000");
    await create.getByRole("button", { name: "Criar" }).click();
    await expect(create).toBeHidden();

    const item = goals(page).getByRole("listitem", { name: new RegExp(`^${name}:`) });
    await expect(item).toBeVisible();
    await expect(item).toHaveAttribute("aria-label", /100,00 de .*500,00/);

    await page.getByRole("button", { name: `Editar meta ${name}` }).click();
    const edit = page.getByRole("dialog", { name: "Editar Meta de Economia" });
    await edit.getByLabel("Valor já guardado").fill("25000");
    await edit.getByRole("button", { name: "Atualizar" }).click();
    await expect(edit).toBeHidden();
    await expect(goals(page).getByRole("listitem", { name: new RegExp(`^${name}:`) })).toHaveAttribute(
      "aria-label",
      /250,00 de .*500,00/
    );
    await expect(page.getByRole("progressbar", { name: `Progresso da meta ${name}` })).toBeVisible();

    await page.getByRole("button", { name: `Excluir meta ${name}` }).click();
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test("a goal needs a name", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Nova meta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nova Meta de Economia" });
    await dialog.getByRole("button", { name: "Criar" }).click();
    await expect(dialog).toBeVisible();
  });
});

test.describe("accounts and goals on every screen size", () => {
  for (const viewport of VIEWPORTS) {
    test(`dialogs fit at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/");

      for (const [button, title] of [
        ["Nova conta", "Nova Conta"],
        ["Nova meta", "Nova Meta de Economia"],
      ] as const) {
        await page.getByRole("button", { name: button }).click();
        const dialog = page.getByRole("dialog", { name: title });
        await expect(dialog).toBeVisible();
        const box = await dialog.boundingBox();
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(viewport.width + 1);
        expect((box?.y ?? -1) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height + 1);
        expect(await seriousViolations(page)).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }
      await expectNoHorizontalOverflow(page);
    });
  }
});
