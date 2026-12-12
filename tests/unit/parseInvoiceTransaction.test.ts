import { describe, it, expect } from "vitest";
import { TransactionCategory } from "~/constants/transactions";
import {
  categorizeInvoiceDescription,
  parseInvoiceAmount,
  parseInvoiceText,
} from "~/lib/parseInvoiceTransaction";

const REFERENCE = new Date(2026, 7, 28); // 28 Aug 2026

describe("parseInvoiceAmount", () => {
  it("parses pt-BR and dot-decimal amounts", () => {
    expect(parseInvoiceAmount("45,90")).toBe(45.9);
    expect(parseInvoiceAmount("1.234,56")).toBe(1234.56);
    expect(parseInvoiceAmount("120.50")).toBe(120.5);
  });
});

describe("parseInvoiceText", () => {
  it("parses DD/MM lines using the reference year", () => {
    const { transactions } = parseInvoiceText("15/08 UBER * TRIP 45,90", REFERENCE);
    expect(transactions).toEqual([
      {
        name: "UBER * TRIP",
        amount: 45.9,
        date: "2026-08-15",
        category: TransactionCategory.TRANSPORTATION,
      },
    ]);
  });

  it("keeps an explicit year and supports R$ and bullets", () => {
    const { transactions } = parseInvoiceText("- 20/08/2025 SUPERMERCADO R$ 1.120,50", REFERENCE);
    expect(transactions[0]).toMatchObject({ date: "2025-08-20", amount: 1120.5 });
  });

  it("parses Nubank-style 'DD MON' lines and strips the card mask", () => {
    const { transactions } = parseInvoiceText("05 AGO •••• 1234 Padaria Pão Quente R$ 12,30", REFERENCE);
    expect(transactions[0]).toMatchObject({
      name: "Padaria Pão Quente",
      date: "2026-08-05",
      category: TransactionCategory.FOOD,
    });
  });

  it("rolls late-year dates back when the invoice is in January", () => {
    const { transactions } = parseInvoiceText("20/12 LOJA 10,00", new Date(2027, 0, 10));
    expect(transactions[0].date).toBe("2026-12-20");
  });

  it("formats installments from either position", () => {
    const { transactions } = parseInvoiceText(
      "15/08 NETFLIX 39,90 01/12\n16/08 LOJA X PARC 02/10 100,00",
      REFERENCE
    );
    expect(transactions.map((t) => t.name)).toEqual(["NETFLIX (1/12)", "LOJA X (2/10)"]);
  });

  it("ignores credits, payments and totals", () => {
    const result = parseInvoiceText(
      "10/08 PAGAMENTO RECEBIDO 500,00\n11/08 ESTORNO LOJA 20,00\n12/08 DEVOLUCAO 15,00-\n13/08 COMPRA 9,90",
      REFERENCE
    );
    expect(result.transactions).toHaveLength(1);
    expect(result.ignoredCount).toBe(3);
  });

  it("drops lines with CPF, card numbers and personal-data keywords", () => {
    const result = parseInvoiceText(
      "15/08 COMPRA 45,90\n15/08 CPF 123.456.789-00 10,00\n15/08 CARTAO 1234 5678 9012 3456 10,00\n15/08 TITULAR JOAO 10,00\n15/08 CPF 12345678900 10,00",
      REFERENCE
    );
    expect(result.transactions).toHaveLength(1);
  });

  it("counts impossible dates as invalid", () => {
    const result = parseInvoiceText("31/02 COMPRA 45,90", REFERENCE);
    expect(result.transactions).toHaveLength(0);
    expect(result.invalidCount).toBe(1);
  });

  it("ignores non-transaction lines", () => {
    const result = parseInvoiceText("Vencimento: 10/09\nTotal da fatura R$ 500,00\n\nPágina 1", REFERENCE);
    expect(result.transactions).toHaveLength(0);
  });

  it("falls back to OTHER for unknown merchants", () => {
    expect(categorizeInvoiceDescription("XYZ COMERCIO LTDA")).toBe(TransactionCategory.OTHER);
  });
});

describe("parseInvoiceText resource limits", () => {
  it("handles a 50-page invoice quickly", () => {
    const line = "15/08 SUPERMERCADO EXEMPLO LTDA 123,45\n";
    const text = line.repeat(4000);
    const started = performance.now();
    const result = parseInvoiceText(text, REFERENCE);
    expect(result.transactions.length).toBe(4000);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("caps lines processed and survives hostile long lines", () => {
    const hostile = `15/08 ${"A ".repeat(50000)}1,2\n`;
    const started = performance.now();
    const result = parseInvoiceText(hostile.repeat(10) + "15/08 OK 1,00\n".repeat(6000), REFERENCE);
    expect(result.transactions.length).toBeLessThanOrEqual(5000);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
