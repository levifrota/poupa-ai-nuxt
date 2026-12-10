import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  PHONES,
  VIEWPORTS,
  buildPdf,
  createTransaction,
  deleteTransactionByName,
  expandIfCard,
  expectNoHorizontalOverflow,
  isPhone,
  openTransactionDialog,
  requireSession,
  searchTransactions,
  seriousViolations,
  startApp,
  uniqueName,
} from "./helpers";

requireSession();

test.beforeEach(async ({ page }) => {
  await startApp(page);
});

const filters = (page: Page) => page.getByRole("search", { name: "Filtrar transações" });

test.describe("transaction dialog", () => {
  for (const viewport of [VIEWPORTS[1], VIEWPORTS[3]]) {
    test(`create, edit and delete at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const name = uniqueName();

      await createTransaction(page, { name });
      await searchTransactions(page, name);
      await expect(page.getByText(name).first()).toBeVisible();

      await expandIfCard(page, name);
      await page.getByRole("button", { name: `Editar transação ${name}` }).first().click();
      const edit = page.getByRole("dialog", { name: "Editar transação" });
      await expect(edit).toBeVisible();
      await edit.getByLabel("Nome").fill(`${name}-editada`);
      await edit.getByRole("button", { name: "Salvar alterações" }).click();
      await expect(edit).toBeHidden();

      await deleteTransactionByName(page, `${name}-editada`);
    });
  }

  test("required fields show inline messages and the dialog stays open", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(dialog.getByText("O nome é obrigatório.")).toBeVisible();
    await expect(dialog.getByText("Escolha a categoria.")).toBeVisible();
    await expect(dialog.getByText("Informe um valor maior que zero.")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("recurrence needs a frequency and the section opens by itself on error", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByLabel("Valor").fill("1000");
    await dialog.getByLabel("Nome").fill(uniqueName());
    await dialog.getByRole("combobox", { name: "Categoria" }).click();
    await page.getByRole("option", { name: "Outros" }).click();
    await dialog.getByRole("button", { name: /Mais opções/ }).click();
    await dialog.getByLabel("Transação recorrente").check();
    await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(dialog.getByText("Escolha a frequência da recorrência.")).toBeVisible();
  });

  test("the date picker preselects today", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: /Mais opções/ }).click();

    const today = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const trigger = dialog.getByRole("button", { name: today });
    await expect(trigger).toBeVisible();

    await trigger.click();
    await expect(page.locator("[data-selected]").first()).toContainText(String(new Date().getDate()));
  });

  test("tags are added as chips and removed again", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: /Mais opções/ }).click();
    const input = dialog.getByLabel("Tags", { exact: true });
    await input.fill("viagem");
    await input.press("Enter");
    await input.fill("mercado,");
    await expect(dialog.getByRole("button", { name: "Remover tag viagem" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Remover tag mercado" })).toBeVisible();
    await dialog.getByRole("button", { name: "Remover tag viagem" }).click();
    await expect(dialog.getByRole("button", { name: "Remover tag viagem" })).toHaveCount(0);
  });

  test("the type selector changes the saved type (deposit)", async ({ page }) => {
    const name = uniqueName("dep");
    await createTransaction(page, { name, type: "Depósito", category: "Salário" });
    try {
      await searchTransactions(page, name);
      await filters(page).getByLabel("Tipo").selectOption({ label: "Depósito" });
      await expect(page.getByText(name).first()).toBeVisible();
      await filters(page).getByLabel("Tipo").selectOption({ label: "Despesa" });
      await expect(page.getByText(name)).toHaveCount(0);
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("a bill shows in the dashboard and can be marked as paid", async ({ page }) => {
    const name = uniqueName("bill");
    await createTransaction(page, {
      name,
      category: "Moradia",
      more: async (dialog) => {
        await dialog.getByLabel("Conta a pagar").check();
      },
    });
    try {
      await page.goto("/");
      const bills = page.getByRole("list", { name: "Contas a pagar próximas do vencimento" });
      await expect(bills.getByText(name)).toBeVisible();
      await page.getByRole("button", { name: `Marcar como paga: ${name}` }).click();
      await expect(bills.getByText(name)).toHaveCount(0);
    } finally {
      await deleteTransactionByName(page, name);
    }
  });
});

test.describe("search, filters and sorting", () => {
  test("search narrows the list, announces the count and clears", async ({ page }) => {
    const name = uniqueName("busca");
    await createTransaction(page, { name });
    try {
      await searchTransactions(page, name);
      await expect(filters(page).getByRole("status")).toContainText("1 transação encontrada");

      await searchTransactions(page, "zzz-sem-resultado-zzz");
      await expect(page.getByText("Nenhuma transação encontrada").first()).toBeVisible();

      await page.getByRole("button", { name: /Limpar filtros/ }).click();
      await expect(page.getByRole("searchbox", { name: "Buscar transações" })).toHaveValue("");
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("search ignores accents and case", async ({ page }) => {
    const name = uniqueName("Açaí");
    await createTransaction(page, { name });
    try {
      await searchTransactions(page, "ACAI");
      await expect(page.getByText(name).first()).toBeVisible();
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("category, payment method and date filters combine", async ({ page }) => {
    const name = uniqueName("filtros");
    await createTransaction(page, { name, category: "Saúde" });
    try {
      await searchTransactions(page, name);
      const form = filters(page);

      await form.getByLabel("Categoria").selectOption({ label: "Saúde" });
      await expect(page.getByText(name).first()).toBeVisible();
      await form.getByLabel("Categoria").selectOption({ label: "Educação" });
      await expect(page.getByText(name)).toHaveCount(0);
      await form.getByLabel("Categoria").selectOption({ label: "Todas" });

      const today = new Date().toISOString().slice(0, 10);
      await form.getByLabel("De").fill(today);
      await form.getByLabel("Até").fill(today);
      await expect(page.getByText(name).first()).toBeVisible();

      await form.getByLabel("De").fill("2000-01-01");
      await form.getByLabel("Até").fill("2000-01-02");
      await expect(page.getByText(name)).toHaveCount(0);

      await page.getByRole("button", { name: /Limpar filtros/ }).click();
      await searchTransactions(page, name);
      await expect(page.getByText(name).first()).toBeVisible();
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("table headers sort with aria-sort (desktop)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/transactions");
    const header = page.getByRole("columnheader", { name: /Valor/ });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", /ascending|descending/);
    const first = await header.getAttribute("aria-sort");
    await header.getByRole("button").click();
    await expect(header).not.toHaveAttribute("aria-sort", first ?? "");
  });

  test("mobile list is grouped by day", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const name = uniqueName("dia");
    await createTransaction(page, { name });
    try {
      await expect(page.getByRole("heading", { name: "Hoje" })).toBeVisible();
    } finally {
      await deleteTransactionByName(page, name);
    }
  });
});

test.describe("import and export", () => {
  test("export respects the active filter and downloads a CSV", async ({ page }) => {
    const name = uniqueName("export");
    await createTransaction(page, { name });
    try {
      await searchTransactions(page, name);
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Exportar CSV das transações" }).click(),
      ]);
      expect(download.suggestedFilename()).toMatch(/^transacoes-\d{4}-\d{2}-\d{2}\.csv$/);
      const text = readFileSync(await download.path(), "utf8");
      expect(text).toContain("Data;Nome;Tipo");
      expect(text).toContain(name);
      expect(text.trim().split("\n")).toHaveLength(2);
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("CSV import saves only after confirmation and flags duplicates", async ({ page }) => {
    const name = uniqueName("csv");
    const csv = `\uFEFFData;Nome;Tipo;Categoria;Método de Pagamento;Valor;Tags\n05/08/2026;${name};Despesa;Alimentação;PIX;10,00;\n`;
    const file = { name: "teste.csv", mimeType: "text/csv", buffer: Buffer.from(csv) };

    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar CSV" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar transações de um CSV/ });
    await dialog.locator("input[type=file]").setInputFiles(file);
    await expect(dialog.getByRole("button", { name: "Importar (1)" })).toBeVisible();
    await dialog.getByRole("button", { name: "Importar (1)" }).click();
    await expect(dialog).toBeHidden();

    try {
      await searchTransactions(page, name);
      await expect(page.getByText(name).first()).toBeVisible();

      await page.getByRole("button", { name: "Importar CSV" }).click();
      await dialog.locator("input[type=file]").setInputFiles(file);
      await expect(dialog.getByText("Possível duplicado")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Importar (0)" })).toBeDisabled();
      await dialog.getByRole("button", { name: "Cancelar" }).click();
    } finally {
      await deleteTransactionByName(page, name);
    }
  });

  test("CSV import asks for column mapping when headers are unknown", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar CSV" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar transações de um CSV/ });
    await dialog.locator("input[type=file]").setInputFiles({
      name: "banco.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("coluna1;coluna2;coluna3\n05/08/2026;Teste;10,00\n"),
    });
    await expect(dialog.getByText(/Não reconhecemos todas as colunas/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
  });

  test("CSV import rejects an empty file with a visible message", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar CSV" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar transações de um CSV/ });
    await dialog.locator("input[type=file]").setInputFiles({ name: "vazio.csv", mimeType: "text/csv", buffer: Buffer.from("") });
    await expect(dialog.getByRole("alert")).toContainText("vazio");
  });

  test("invoice PDF is read in the browser and imported after review", async ({ page }) => {
    const name = `E2E${Date.now()}`;
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));

    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar fatura" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar fatura/ });
    await dialog.locator("#invoice-file-input").setInputFiles({
      name: "fatura.pdf",
      mimeType: "application/pdf",
      buffer: buildPdf([`15/08 ${name} 12,30`, "16/08 PAGAMENTO RECEBIDO 500,00", "Total da fatura 12,30"]),
    });

    await expect(dialog.getByRole("button", { name: "Importar (1)" })).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByRole("textbox", { name: /Nome do lançamento/ })).toHaveValue(name);
    expect(requests.filter((url) => url.includes("/api/invoices"))).toHaveLength(0);

    await dialog.getByRole("button", { name: "Importar (1)" }).click();
    await expect(dialog).toBeHidden();
    await deleteTransactionByName(page, name);
  });

  test("invoice import rejects a file that is not a readable PDF", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Importar fatura" }).click();
    const dialog = page.getByRole("dialog", { name: /Importar fatura/ });
    await dialog.locator("#invoice-file-input").setInputFiles({
      name: "falso.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("isto não é um pdf"),
    });
    await expect(dialog.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("import review dialogs fit every screen", () => {
  const SIZES = [...PHONES, ...VIEWPORTS];

  async function expectReviewFits(page: Page, dialog: Locator, confirm: Locator, size: { width: number; height: number }) {
    const box = await dialog.boundingBox();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(size.width + 1);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(size.height + 1);
    await expect(confirm).toBeInViewport();
    // Nothing inside may be wider than the dialog (no sideways scrolling).
    const overflow = await dialog.evaluate((element) =>
      [...element.querySelectorAll<HTMLElement>("*")].filter((child) => child.scrollWidth > child.clientWidth + 1 && getComputedStyle(child).overflowX === "visible" && child.getBoundingClientRect().right > element.getBoundingClientRect().right + 1).length
    );
    expect(overflow, "elements sticking out of the dialog").toBe(0);
    expect(await seriousViolations(page)).toEqual([]);
  }

  for (const size of SIZES) {
    test(`invoice review at ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/transactions");
      await page.getByRole("button", { name: "Importar fatura" }).click();
      const dialog = page.getByRole("dialog", { name: /Importar fatura/ });
      const lines = Array.from({ length: 14 }, (_, index) => `${String(index + 1).padStart(2, "0")}/08 LOJA E2E ${index} 1${index},50`);
      await dialog.locator("#invoice-file-input").setInputFiles({
        name: "fatura.pdf",
        mimeType: "application/pdf",
        buffer: buildPdf(lines),
      });
      const confirm = dialog.getByRole("button", { name: /^Importar \(\d+\)$/ });
      await expect(confirm).toBeVisible({ timeout: 20_000 });
      await expectReviewFits(page, dialog, confirm, size);
      await page.screenshot({ path: `test-results/invoice-review-${size.name}.png` });
    });

    test(`csv review at ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/transactions");
      await page.getByRole("button", { name: "Importar CSV" }).click();
      const dialog = page.getByRole("dialog", { name: /Importar transações de um CSV/ });
      const rows = Array.from({ length: 10 }, (_, index) => `${String(index + 1).padStart(2, "0")}/08/2026;Loja e2e com um nome bem longo ${index};Despesa;Alimentação;PIX;${index + 10},00;`);
      await dialog.locator("input[type=file]").setInputFiles({
        name: "extrato.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(`Data;Nome;Tipo;Categoria;Método de Pagamento;Valor;Tags\n${rows.join("\n")}\n`),
      });
      const confirm = dialog.getByRole("button", { name: /^Importar \(\d+\)$/ });
      await expect(confirm).toBeVisible({ timeout: 20_000 });
      await expectReviewFits(page, dialog, confirm, size);
      await page.screenshot({ path: `test-results/csv-review-${size.name}.png` });
    });
  }
});

test.describe("transactions page quality", () => {
  for (const viewport of VIEWPORTS) {
    test(`no overflow and no serious a11y issues at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/transactions");
      await expect(page.getByRole("heading", { level: 1, name: "Transações" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }

  test("the add dialog fits the screen and has no serious a11y issues", async ({ page }) => {
    await openTransactionDialog(page);
    const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
    await dialog.getByRole("button", { name: /Mais opções/ }).click();
    const box = await dialog.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.y >= 0 && box.y + box.height <= viewport.height + 1).toBe(true);
    expect(await seriousViolations(page)).toEqual([]);
    if (isPhone(page)) await expect(dialog.getByRole("button", { name: "Adicionar", exact: true })).toBeInViewport();
  });
});
