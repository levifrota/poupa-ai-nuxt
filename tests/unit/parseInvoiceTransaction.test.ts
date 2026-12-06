import { describe, it, expect } from "vitest";
import { TransactionCategory } from "~/constants/transactions";
import {
  filterInvoiceLines,
  parseGeminiInvoiceTransactionsJson,
} from "~/lib/parseInvoiceTransaction";

describe("filterInvoiceLines", () => {
  it("keeps lines that look like a transaction (DD/MM DESCRIPTION AMOUNT)", () => {
    const raw = "15/08 UBER * TRIP 45,90\n20/08/2026 SUPERMERCADO 120.50";
    const result = filterInvoiceLines(raw);
    expect(result).toBe("15/08 UBER * TRIP 45,90\n20/08/2026 SUPERMERCADO 120.50");
  });

  it("strips lines containing a CPF", () => {
    const raw = "15/08 COMPRA 45,90\nCPF: 123.456.789-00";
    expect(filterInvoiceLines(raw)).toBe("15/08 COMPRA 45,90");
  });

  it("strips lines containing a masked card number", () => {
    const raw = "15/08 COMPRA 45,90\nCartão final 1234.5678.9012.3456";
    expect(filterInvoiceLines(raw)).toBe("15/08 COMPRA 45,90");
  });

  it("strips lines with sensitive keywords (address, cardholder name)", () => {
    const raw =
      "15/08 COMPRA 45,90\nTitular: João da Silva\nEndereço: Rua das Flores, 123\nCEP 01234-000";
    expect(filterInvoiceLines(raw)).toBe("15/08 COMPRA 45,90");
  });

  it("strips blank lines and non-transaction lines (totals, headers)", () => {
    const raw = "15/08 COMPRA 45,90\n\nTotal da fatura: R$ 500,00\nVencimento: 10/09";
    expect(filterInvoiceLines(raw)).toBe("15/08 COMPRA 45,90");
  });

  it("returns an empty string when nothing survives filtering", () => {
    expect(filterInvoiceLines("CPF: 123.456.789-00\nTotal: 500,00")).toBe("");
  });

  it("keeps lines with a leading bullet/prefix before the date", () => {
    const raw = "- 15/08 UBER 45,90\n* 20/08 IFOOD 32,00";
    expect(filterInvoiceLines(raw)).toBe("- 15/08 UBER 45,90\n* 20/08 IFOOD 32,00");
  });

  it("keeps lines with a trailing installment counter after the amount", () => {
    const raw = "15/08 NETFLIX 39,90 01/12";
    expect(filterInvoiceLines(raw)).toBe("15/08 NETFLIX 39,90 01/12");
  });

  it("keeps lines with an R$ currency symbol before the amount", () => {
    const raw = "15/08 COMPRA R$ 45,90\n20/08 COMPRA R$45,90";
    expect(filterInvoiceLines(raw)).toBe("15/08 COMPRA R$ 45,90\n20/08 COMPRA R$45,90");
  });
});

describe("parseGeminiInvoiceTransactionsJson", () => {
  it("parses a valid array of transactions", () => {
    const raw = JSON.stringify({
      transactions: [
        { name: "Uber", amount: 45.9, date: "2026-08-15", category: TransactionCategory.TRANSPORTATION },
        { name: "Mercado", amount: 120.5, date: "2026-08-20", category: TransactionCategory.FOOD },
      ],
    });

    expect(parseGeminiInvoiceTransactionsJson(raw)).toEqual({
      transactions: [
        { name: "Uber", amount: 45.9, date: "2026-08-15", category: TransactionCategory.TRANSPORTATION },
        { name: "Mercado", amount: 120.5, date: "2026-08-20", category: TransactionCategory.FOOD },
      ],
      invalidCount: 0,
    });
  });

  it("strips a markdown json fence before parsing", () => {
    const raw = `\`\`\`json\n${JSON.stringify({
      transactions: [{ name: "Uber", amount: 45.9, date: "2026-08-15", category: TransactionCategory.TRANSPORTATION }],
    })}\n\`\`\``;

    expect(parseGeminiInvoiceTransactionsJson(raw).transactions).toHaveLength(1);
  });

  it("counts invalid items instead of throwing", () => {
    const raw = JSON.stringify({
      transactions: [
        { name: "Uber", amount: 45.9, date: "2026-08-15", category: TransactionCategory.TRANSPORTATION },
        { name: "", amount: 10, date: "2026-08-15", category: TransactionCategory.FOOD },
        { name: "Sem valor", amount: -5, date: "2026-08-15", category: TransactionCategory.FOOD },
        { name: "Data inválida", amount: 10, date: "15/08/2026", category: TransactionCategory.FOOD },
      ],
    });

    expect(parseGeminiInvoiceTransactionsJson(raw)).toEqual({
      transactions: [
        { name: "Uber", amount: 45.9, date: "2026-08-15", category: TransactionCategory.TRANSPORTATION },
      ],
      invalidCount: 3,
    });
  });

  it("falls back to OTHER when the category is missing or invalid", () => {
    const raw = JSON.stringify({
      transactions: [
        { name: "Uber", amount: 45.9, date: "2026-08-15", category: "NOT_A_REAL_CATEGORY" },
        { name: "Sem categoria", amount: 10, date: "2026-08-15" },
      ],
    });

    const result = parseGeminiInvoiceTransactionsJson(raw);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]?.category).toBe(TransactionCategory.OTHER);
    expect(result.transactions[1]?.category).toBe(TransactionCategory.OTHER);
  });

  it("returns an empty list when transactions is missing or not an array", () => {
    expect(parseGeminiInvoiceTransactionsJson(JSON.stringify({}))).toEqual({
      transactions: [],
      invalidCount: 0,
    });
  });

  it("throws the error message reported by Gemini", () => {
    const raw = JSON.stringify({ error: "Não foi possível processar a fatura" });
    expect(() => parseGeminiInvoiceTransactionsJson(raw)).toThrow(
      "Não foi possível processar a fatura"
    );
  });

  it("throws a friendly error when the response isn't valid JSON", () => {
    expect(() => parseGeminiInvoiceTransactionsJson("not json at all")).toThrow(/entender/);
  });
});
