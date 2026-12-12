import { expect, test, type Page } from "@playwright/test";
import {
  PHONES,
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

const htmlClass = (page: Page) => page.evaluate(() => document.documentElement.className);

test.describe("appearance", () => {
  test("theme, font and size apply immediately and survive a reload", async ({ page }) => {
    await page.goto("/settings");

    await page.getByRole("combobox", { name: "Temas Gerais" }).click();
    await page.getByRole("option", { name: "Alto Contraste" }).click();
    await expect.poll(() => htmlClass(page)).toContain("high-contrast");

    await page.getByRole("combobox", { name: "Fonte", exact: true }).click();
    await page.getByRole("option", { name: /Dislexi|OpenDyslexic/i }).click();
    await expect.poll(() => htmlClass(page)).toContain("font-open-dyslexic");

    await page.getByRole("combobox", { name: "Tamanho da Fonte" }).click();
    await page.getByRole("option", { name: /Grande/i }).click();
    await expect.poll(() => htmlClass(page)).toContain("text-large");

    await page.reload();
    await expect.poll(() => htmlClass(page)).toContain("high-contrast");
    await expect.poll(() => htmlClass(page)).toContain("font-open-dyslexic");
    await expect.poll(() => htmlClass(page)).toContain("text-large");
  });

  for (const theme of ["Claro", "Protanopia", "Tritanopia", "Geral"]) {
    test(`the ${theme} theme can be selected`, async ({ page }) => {
      await page.goto("/settings");
      await page.getByRole("combobox", { name: "Temas Gerais" }).click();
      await page.getByRole("option", { name: theme, exact: true }).click();
      await expect(page.getByRole("combobox", { name: "Temas Gerais" })).toContainText(theme);
    });
  }
});

test.describe("currency", () => {
  test("a foreign currency is remembered with functionality cookies and cleared without them", async ({ page }) => {
    await page.goto("/settings#moeda");
    await page.getByRole("combobox", { name: "Moeda de exibição" }).click();
    await page.getByRole("option", { name: /Euro/ }).click();
    expect(await page.evaluate(() => localStorage.getItem("poupa-ai:selected-currency"))).toBe("EUR");

    await page.goto("/");
    await expect(page.getByRole("group", { name: /Receitas:/ })).toContainText("€");

    await page.goto("/settings#privacidade");
    await page.getByRole("switch", { name: "Funcionalidade" }).click();
    await page.getByRole("button", { name: "Salvar preferências" }).click();
    expect(await page.evaluate(() => localStorage.getItem("poupa-ai:selected-currency"))).toBeNull();
  });

  test("the exchange-rate API is not contacted while the currency is BRL", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("er-api.com")) calls.push(request.url());
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Firestore keeps a connection open, so "networkidle" never settles; wait a fixed moment instead.
    await page.waitForTimeout(2500);
    expect(calls).toEqual([]);
  });
});

test.describe("budgets", () => {
  test("need an explicit save and persist after reload", async ({ page }) => {
    await page.goto("/settings#orcamentos");
    const save = page.getByRole("button", { name: "Salvar orçamentos" });
    const input = page.getByRole("textbox", { name: "Limite mensal para Alimentação", exact: true });

    await expect(save).toBeDisabled();
    await input.fill("5000");
    await expect(save).toBeEnabled();
    await page.getByRole("button", { name: "Descartar mudanças" }).click();
    await expect(save).toBeDisabled();

    await input.fill("5000");
    await save.click();
    await expect(page.getByText("Orçamentos salvos.")).toBeVisible();

    await page.reload();
    await expect(page.getByRole("textbox", { name: "Limite mensal para Alimentação", exact: true })).toHaveValue(/50,00/);

    await page.getByRole("textbox", { name: "Limite mensal para Alimentação", exact: true }).fill("0");
    await page.getByRole("button", { name: "Salvar orçamentos" }).click();
    await expect(page.getByText("Orçamentos salvos.")).toBeVisible();
  });
});

test.describe("shared budgets", () => {
  test("create and delete a shared budget", async ({ page }) => {
    const name = uniqueName("familia");
    await page.goto("/settings#compartilhado");
    await page.getByRole("button", { name: "Novo Orçamento" }).click();
    const dialog = page.getByRole("dialog", { name: "Novo Orçamento Compartilhado" });
    await dialog.getByLabel("Nome").fill(name);
    await dialog.getByRole("button", { name: "Criar" }).click();
    await expect(dialog).toBeHidden();

    const list = page.getByRole("list", { name: "Lista de orçamentos compartilhados" });
    await expect(list.getByText(name)).toBeVisible();
    await expect(page.getByRole("textbox", { name: new RegExp(`E-mail para convidar para ${name}`) })).toBeVisible();

    await page.getByRole("button", { name: `Excluir orçamento compartilhado ${name}` }).click();
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test("a shared budget needs a name", async ({ page }) => {
    await page.goto("/settings#compartilhado");
    await page.getByRole("button", { name: "Novo Orçamento" }).click();
    const dialog = page.getByRole("dialog", { name: "Novo Orçamento Compartilhado" });
    await dialog.getByRole("button", { name: "Criar" }).click();
    await expect(dialog).toBeVisible();
  });
});

test.describe("telegram, privacy and profile", () => {
  test("generates a link code that expires in 10 minutes", async ({ page }) => {
    await page.goto("/settings#telegram");
    const generate = page.getByRole("button", { name: "Gerar código de vínculo" });
    test.skip((await generate.count()) === 0, "This test account already has Telegram linked");
    await generate.click();
    await expect(page.getByLabel("Código de vínculo")).toHaveText(/^[A-Z0-9]{8}$/);
    await expect(page.getByText("O código expira em 10 minutos.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar código de vínculo" })).toBeVisible();
  });

  test("cookie preferences are saved and shown in the stored consent", async ({ page }) => {
    await page.goto("/settings#privacidade");
    await page.getByRole("switch", { name: "Analytics" }).click();
    await page.getByRole("button", { name: "Salvar preferências" }).click();
    await expect(page.getByText("Preferências salvas.")).toBeVisible();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("poupa-ai-cookie-consent") ?? "{}"));
    expect(stored.preferences.analytics).toBe(true);
    await expect(page.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute("href", "/privacidade");
    await expect(page.getByRole("link", { name: "Termos de Uso" })).toHaveAttribute("href", "/termos");
  });

  test("the profile dialog opens from the user menu", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("menuitem", { name: "Menu do usuário" }).or(page.getByRole("button", { name: "Menu do usuário" })).first().click();
    await page.getByRole("menuitem", { name: "Gerenciar Perfil" }).click();
    await expect(page.getByRole("dialog", { name: "Perfil do Usuário" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
  });

  test("the settings sections navigate with in-page links", async ({ page }) => {
    await page.goto("/settings");
    const nav = page.getByRole("navigation", { name: "Seções das configurações" });
    for (const label of ["Aparência", "Moeda", "Orçamentos", "Compartilhado", "Telegram", "Privacidade", "Ajuda"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await nav.getByRole("link", { name: "Ajuda" }).click();
    await expect(page.getByRole("button", { name: "Refazer Tour" })).toBeInViewport();
  });
});

test.describe("other pages", () => {
  test("the subscription page is a simulation with no payment", async ({ page }) => {
    await page.goto("/subscription");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("button", { name: /Assinar/ }).first().click();
    await expect(page.getByRole("dialog")).toContainText(/em breve/i);
  });

  test("shared notification text pre-fills a transaction for confirmation", async ({ page }) => {
    await page.goto("/shared-transaction?text=" + encodeURIComponent("Compra aprovada R$ 45,90 em MERCADO CENTRAL"));
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Valor")).toHaveValue(/45,90/);
    await dialog.getByRole("button", { name: "Cancelar" }).click();
  });

  test("unknown routes show an error page with a way back", async ({ page }) => {
    await page.goto("/rota-que-nao-existe");
    await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
    await page.getByRole("button", { name: /Voltar para o início/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("settings on phones", () => {
  for (const phone of PHONES) {
    test(`fits ${phone.name} with no serious a11y issues`, async ({ page }) => {
      await page.setViewportSize({ width: phone.width, height: phone.height });
      await page.goto("/settings");
      await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
});
