import AxeBuilder from "@axe-core/playwright";
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

export const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 640 },
  { name: "mobile-375", width: 375, height: 667 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

/** Common smartphone screens (portrait). The app is mobile-first, so these are the main targets. */
export const PHONES = [
  { name: "small-320x568", width: 320, height: 568 },
  { name: "android-360x740", width: 360, height: 740 },
  { name: "iphone-390x844", width: 390, height: 844 },
  { name: "pixel-412x915", width: 412, height: 915 },
] as const;

export const THEMES = ["light", "dark", "high-contrast", "deuteranopia"] as const;

export const AUTH_FILE = "e2e/.auth/state.json";

/** Skips a whole file when no saved test session exists. */
export function requireSession() {
  test.skip(!existsSync(AUTH_FILE), "Run `npm run e2e:login` first to save a test session");
}

/** The Nuxt devtools overlay (dev server only) sits over the bottom of the screen and steals taps. */
async function hideDevtools(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "#nuxt-devtools-container, nuxt-devtools-frame { display: none !important; }";
      document.head.appendChild(style);
    });
  });
}

/** Stores the cookie choice and theme before the app boots, so banners and themes are deterministic. */
export async function prepare(page: Page, theme: string = "light") {
  await hideDevtools(page);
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

/** Authenticated pages: all cookies accepted and the tour marked as done (it is tested separately). */
export async function startApp(
  page: Page,
  options: { theme?: string; fontSize?: string; fontFamily?: string } = {}
) {
  await hideDevtools(page);
  await page.addInitScript(
    ({ theme, fontSize, fontFamily }) => {
      localStorage.setItem(
        "poupa-ai-cookie-consent",
        JSON.stringify({
          hasConsented: true,
          preferences: { essential: true, analytics: false, functionality: true },
          consentedAt: new Date().toISOString(),
          policyVersion: "2.0.0",
        })
      );
      localStorage.setItem("onboarding-completed", "true");
      if (theme) document.cookie = `theme=${theme}; path=/`;
      if (fontSize) document.cookie = `fontSize=${fontSize}; path=/`;
      if (fontFamily) document.cookie = `fontFamily=${fontFamily}; path=/`;
    },
    { theme: options.theme, fontSize: options.fontSize, fontFamily: options.fontFamily }
  );
  // confirm() is used for destructive actions; accept them.
  page.on("dialog", (dialog) => dialog.accept());
}

export const uniqueName = (prefix = "e2e") => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
}

/** WCAG 2.2 A/AA scan. Returns serious and critical violations only. */
export async function seriousViolations(page: Page, options: { exclude?: string[] } = {}) {
  // The sticky bottom nav would count as "obscuring" whatever sits behind it at the current scroll.
  await page.addStyleTag({ content: 'nav[aria-label="Navegação principal"] { position: static !important; }' });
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

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024;

export async function openTransactionDialog(page: Page) {
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Adicionar transação" }).click();
  await expect(page.getByRole("dialog", { name: "Adicionar transação" })).toBeVisible();
}

export interface NewTransaction {
  name: string;
  /** Digits typed into the money field, which treats them as cents ("1234" = R$ 12,34). */
  cents?: string;
  type?: "Despesa" | "Depósito" | "Investimento";
  category?: string;
  more?: (dialog: ReturnType<Page["getByRole"]>) => Promise<void>;
}

export async function createTransaction(page: Page, input: NewTransaction) {
  await openTransactionDialog(page);
  const dialog = page.getByRole("dialog", { name: "Adicionar transação" });
  if (input.type) await dialog.getByText(input.type, { exact: true }).click();
  await dialog.getByLabel("Valor").fill(input.cents ?? "1234");
  await dialog.getByLabel("Nome").fill(input.name);
  await dialog.getByRole("combobox", { name: "Categoria" }).click();
  await page.getByRole("option", { name: input.category ?? "Alimentação" }).click();
  if (input.more) {
    await dialog.getByRole("button", { name: /Mais opções/ }).click();
    await input.more(dialog);
  }
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function searchTransactions(page: Page, term: string) {
  await page.getByRole("searchbox", { name: "Buscar transações" }).fill(term);
}

/** On phones every transaction is a collapsed card; expand it so its buttons are reachable. */
export async function expandIfCard(page: Page, name: string) {
  const toggle = page.getByRole("button", { name: new RegExp(`${name}.*Expandir detalhes`) });
  if (await toggle.count()) await toggle.first().click();
}

export async function deleteTransactionByName(page: Page, name: string) {
  await page.goto("/transactions");
  await searchTransactions(page, name);
  await expect(page.getByText(name).first()).toBeVisible();
  await expandIfCard(page, name);
  await page.getByRole("button", { name: `Excluir transação ${name}` }).first().click();
  await expect(page.getByText(name)).toHaveCount(0);
}

/** Builds a tiny valid single-page PDF whose text lines are `lines` (no parentheses allowed). */
export function buildPdf(lines: string[]): Buffer {
  const content = `BT /F1 12 Tf 50 750 Td 16 TL ${lines.map((line) => `(${line}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}
