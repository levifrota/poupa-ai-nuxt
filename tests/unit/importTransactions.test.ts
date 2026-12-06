import { describe, it, expect } from "vitest";
import { TransactionCategory, TransactionPaymentMethod, TransactionType } from "~/constants/transactions";
import { transactionsToCsv } from "~/lib/exportTransactions";
import {
  buildImportRows,
  detectFormat,
  detectMapping,
  findDuplicateRows,
  missingRequiredFields,
  parseCsvAmount,
  parseCsvDate,
  parseCsvText,
} from "~/lib/importTransactions";

describe("parseCsvAmount", () => {
  it.each([
    ["45,90", 45.9],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["R$ 1.234,56", 1234.56],
    ["-50,50", -50.5],
    ["(50,00)", -50],
    ["50,00-", -50],
    ["1234.56", 1234.56],
    ["1.234.567,89", 1234567.89],
  ])("parses %s", (raw, expected) => {
    expect(parseCsvAmount(raw)).toBe(expected);
  });

  it.each(["1.234", "1,234", "abc", "", "1,2,3"])("rejects ambiguous or invalid %s", (raw) => {
    expect(Number.isNaN(parseCsvAmount(raw))).toBe(true);
  });
});

describe("parseCsvDate", () => {
  it("parses common formats and rejects impossible dates", () => {
    expect(parseCsvDate("05/08/2026")).toBe("2026-08-05");
    expect(parseCsvDate("5-8-26")).toBe("2026-08-05");
    expect(parseCsvDate("2026-08-05")).toBe("2026-08-05");
    expect(parseCsvDate("2026-08-05T10:00:00Z")).toBe("2026-08-05");
    expect(parseCsvDate("31/02/2026")).toBeUndefined();
    expect(parseCsvDate("hoje")).toBeUndefined();
  });
});

describe("parseCsvText", () => {
  it("strips the BOM and detects ';' and ',' delimiters", () => {
    expect(parseCsvText("\uFEFFData;Nome\n01/01/2026;A").delimiter).toBe(";");
    expect(parseCsvText("date,title\n2026-01-01,A").delimiter).toBe(",");
    expect(parseCsvText("\uFEFFData;Nome\n01/01/2026;A").headers[0]).toBe("Data");
  });

  it("keeps quoted fields with embedded newlines and delimiters", () => {
    const table = parseCsvText('Data;Nome\n01/01/2026;"Linha 1\nLinha; 2"');
    expect(table.rows[0][1]).toBe("Linha 1\nLinha; 2");
  });

  it("handles CRLF line endings", () => {
    expect(parseCsvText("a;b\r\n1;2\r\n3;4").rows).toHaveLength(2);
  });
});

describe("format detection and mapping", () => {
  it("recognises the app export and the Nubank card format", () => {
    expect(detectFormat(["Data", "Nome", "Tipo", "Categoria", "Método de Pagamento", "Valor", "Tags"])).toBe("poupa");
    expect(detectFormat(["date", "category", "title", "amount"])).toBe("nubank-card");
    expect(detectFormat(["foo", "bar"])).toBe("generic");
  });

  it("maps aliases in Portuguese and English", () => {
    expect(detectMapping(["Data da Compra", "Descrição", "Valor (R$)"])).toMatchObject({ date: 0, name: 1 });
    expect(missingRequiredFields(detectMapping(["foo", "bar"]))).toEqual(["date", "name", "amount"]);
  });
});

describe("buildImportRows", () => {
  it("imports the app's own export round trip", () => {
    const csv = transactionsToCsv([
      {
        id: "1",
        name: "Mercado; do Zé",
        amount: 123.45,
        type: TransactionType.EXPENSE,
        category: TransactionCategory.FOOD,
        paymentMethod: TransactionPaymentMethod.PIX,
        date: new Date(2026, 7, 5),
        userId: "u",
        createdAt: new Date(),
        updatedAt: new Date(),
        tags: ["a", "b"],
      },
    ]);
    const table = parseCsvText(csv);
    const result = buildImportRows(table, detectMapping(table.headers));

    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({
      name: "Mercado; do Zé",
      amount: 123.45,
      type: TransactionType.EXPENSE,
      category: TransactionCategory.FOOD,
      paymentMethod: TransactionPaymentMethod.PIX,
      date: "2026-08-05",
      tags: ["a", "b"],
    });
  });

  it("imports Nubank card rows: purchases are expenses, payments are ignored", () => {
    const table = parseCsvText(
      "date,category,title,amount\n2026-08-05,restaurante,Padaria Pão,12.30\n2026-08-06,,Pagamento recebido,-500.00"
    );
    const result = buildImportRows(table, detectMapping(table.headers));

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      type: TransactionType.EXPENSE,
      paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
      amount: 12.3,
      category: TransactionCategory.FOOD,
    });
    expect(result.ignoredCount).toBe(1);
  });

  it("deduces type from the sign in generic statements and warns", () => {
    const table = parseCsvText("Data;Descrição;Valor\n05/08/2026;Salário;5.000,00\n06/08/2026;Uber;-20,00");
    const result = buildImportRows(table, detectMapping(table.headers));

    expect(result.rows.map((row) => row.type)).toEqual([TransactionType.DEPOSIT, TransactionType.EXPENSE]);
    expect(result.rows[0].warnings.length).toBeGreaterThan(0);
  });

  it("reports invalid rows with their row numbers instead of failing", () => {
    const table = parseCsvText("Data;Nome;Valor\n31/02/2026;A;10,00\n05/08/2026;;10,00\n05/08/2026;B;1.234\n05/08/2026;C;10,00");
    const result = buildImportRows(table, detectMapping(table.headers));

    expect(result.rows).toHaveLength(1);
    expect(result.errors.map((error) => error.rowNumber)).toEqual([2, 3, 4]);
  });

  it("treats formula-like text as plain text and restores the exporter's apostrophe", () => {
    const table = parseCsvText("Data;Nome;Valor\n05/08/2026;'=HYPERLINK(\"x\");10,00");
    const result = buildImportRows(table, detectMapping(table.headers));
    expect(result.rows[0].name).toBe('=HYPERLINK("x")');
  });

  it("caps the number of rows", () => {
    const body = Array.from({ length: 600 }, (_, i) => `05/08/2026;Item ${i};1,00`).join("\n");
    const table = parseCsvText(`Data;Nome;Valor\n${body}`);
    expect(buildImportRows(table, detectMapping(table.headers)).rows).toHaveLength(500);
  });
});

describe("findDuplicateRows", () => {
  it("flags duplicates inside the file and against existing transactions", () => {
    const table = parseCsvText("Data;Nome;Valor\n05/08/2026;Café;10,00\n05/08/2026;CAFÉ;10,00\n06/08/2026;Outro;5,00");
    const { rows } = buildImportRows(table, detectMapping(table.headers));
    const duplicates = findDuplicateRows(rows, [
      { date: new Date(2026, 7, 6), amount: 5, type: TransactionType.DEPOSIT, name: "outro" },
    ]);
    expect([...duplicates].sort()).toEqual([3, 4]);
  });
});

describe("export formula neutralisation", () => {
  it("prefixes risky cells with an apostrophe", () => {
    const csv = transactionsToCsv([
      {
        id: "1",
        name: "=cmd|' /C calc'!A0",
        amount: 1,
        type: TransactionType.EXPENSE,
        category: TransactionCategory.OTHER,
        paymentMethod: TransactionPaymentMethod.OTHER,
        date: new Date(2026, 0, 1),
        userId: "u",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    expect(csv).toContain(";'=cmd|");
  });
});
