import Papa from "papaparse";
import {
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_OPTIONS,
  TransactionCategory,
  TransactionPaymentMethod,
  TransactionType,
} from "~/constants/transactions.js";
import { categorizeInvoiceDescription } from "~/lib/parseInvoiceTransaction.js";

export const MAX_CSV_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 500;
const MAX_NAME_LENGTH = 120;

export type CsvField = "date" | "name" | "amount" | "type" | "category" | "paymentMethod" | "tags";
export type CsvMapping = Partial<Record<CsvField, number>>;
export type CsvFormat = "poupa" | "nubank-card" | "generic";

export interface CsvTable {
  headers: string[];
  rows: string[][];
  delimiter: string;
}

export interface CsvImportRow {
  rowNumber: number;
  name: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  paymentMethod: TransactionPaymentMethod;
  /** ISO date ("YYYY-MM-DD"). */
  date: string;
  tags: string[];
  warnings: string[];
}

export interface CsvImportResult {
  rows: CsvImportRow[];
  errors: { rowNumber: number; message: string }[];
  /** Rows skipped on purpose (e.g. card payments in a Nubank statement). */
  ignoredCount: number;
}

export function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const HEADER_ALIASES: Record<CsvField, string[]> = {
  date: ["data", "date", "data da compra", "data lancamento", "data transacao", "data movimentacao", "dt"],
  name: ["nome", "name", "titulo", "title", "descricao", "description", "estabelecimento", "historico", "lancamento", "memo"],
  amount: ["valor", "amount", "value", "quantia", "valor r"],
  type: ["tipo", "type"],
  category: ["categoria", "category"],
  paymentMethod: ["metodo de pagamento", "forma de pagamento", "pagamento", "payment method", "payment", "metodo"],
  tags: ["tags", "etiquetas", "marcadores"],
};

export function detectMapping(headers: string[]): CsvMapping {
  const normalized = headers.map(normalizeHeader);
  const mapping: CsvMapping = {};

  (Object.keys(HEADER_ALIASES) as CsvField[]).forEach((field) => {
    const index = normalized.findIndex((header) => HEADER_ALIASES[field].includes(header));
    if (index >= 0) mapping[field] = index;
  });

  return mapping;
}

export function detectFormat(headers: string[]): CsvFormat {
  const normalized = headers.map(normalizeHeader);
  const joined = normalized.join("|");

  if (joined === "data|nome|tipo|categoria|metodo de pagamento|valor|tags") return "poupa";
  if (joined === "date|category|title|amount") return "nubank-card";
  return "generic";
}

/** Removes the apostrophe the exporter adds to neutralise spreadsheet formulas. */
function restoreFormulaPrefix(value: string): string {
  return /^'[=+\-@]/.test(value) ? value.slice(1) : value;
}

export function parseCsvText(rawText: string): CsvTable {
  const text = rawText.replace(/^\uFEFF/, "");
  const result = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimitersToGuess: [";", ",", "\t", "|"],
  });

  const [headerRow, ...rows] = result.data;
  return {
    headers: (headerRow ?? []).map((header) => header.trim()),
    rows,
    delimiter: result.meta.delimiter,
  };
}

/**
 * Parses "R$ 1.234,56", "1,234.56", "-50,50" or "(50,00)". Returns NaN when the
 * separators are ambiguous (e.g. "1.234" or "1,234") instead of guessing.
 */
export function parseCsvAmount(raw: string): number {
  let value = raw.trim().replace(/R\$|\s/g, "");
  if (!value) return NaN;

  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }
  if (value.startsWith("-")) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith("+")) {
    value = value.slice(1);
  }
  if (value.endsWith("-")) {
    negative = true;
    value = value.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(value)) return NaN;

  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  let normalized: string;

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSeparator = lastComma > lastDot ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? "." : ",";
    normalized = value.split(thousandsSeparator).join("").replace(decimalSeparator, ".");
  } else if (lastComma >= 0 || lastDot >= 0) {
    const separator = lastComma >= 0 ? "," : ".";
    const parts = value.split(separator);
    const decimals = parts[parts.length - 1] ?? "";

    if (parts.length > 2) {
      if (!parts.slice(1).every((part) => part.length === 3)) return NaN;
      normalized = parts.join("");
    } else if (decimals.length === 3) {
      return NaN;
    } else {
      normalized = `${parts[0]}.${decimals}`;
    }
  } else {
    normalized = value;
  }

  const number = Number(normalized);
  if (!Number.isFinite(number)) return NaN;
  return negative ? -number : number;
}

/** Accepts dd/mm/yyyy, dd-mm-yyyy, dd/mm/yy and yyyy-mm-dd (with optional time). */
export function parseCsvDate(raw: string): string | undefined {
  const value = raw.trim();
  let day: number;
  let month: number;
  let year: number;

  let match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(value);
  if (match) {
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/.exec(value))) {
    day = Number(match[1]);
    month = Number(match[2]);
    year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  } else {
    return undefined;
  }

  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function matchEnumByLabel<T extends string>(
  raw: string,
  enumValues: T[],
  labels: Record<string, string>
): T | undefined {
  const normalized = normalizeHeader(raw);
  if (!normalized) return undefined;

  return enumValues.find(
    (value) => normalizeHeader(value) === normalized || normalizeHeader(labels[value] ?? "") === normalized
  );
}

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  TRANSACTION_TYPE_OPTIONS.map((option) => [option.value, option.label])
);

function parseType(raw: string): TransactionType | undefined {
  const exact = matchEnumByLabel(raw, Object.values(TransactionType), TYPE_LABELS);
  if (exact) return exact;

  const normalized = normalizeHeader(raw);
  if (/^(despesa|saida|debito|gasto)/.test(normalized)) return TransactionType.EXPENSE;
  if (/^(receita|entrada|credito|deposito)/.test(normalized)) return TransactionType.DEPOSIT;
  if (/^investimento/.test(normalized)) return TransactionType.INVESTMENT;
  return undefined;
}

function parseCategory(rawCategory: string, name: string): TransactionCategory {
  const exact = matchEnumByLabel(
    rawCategory,
    Object.values(TransactionCategory),
    TRANSACTION_CATEGORY_LABELS
  );
  if (exact) return exact;

  const fromCategoryText = rawCategory ? categorizeInvoiceDescription(rawCategory) : TransactionCategory.OTHER;
  if (fromCategoryText !== TransactionCategory.OTHER) return fromCategoryText;
  return categorizeInvoiceDescription(name);
}

function parsePaymentMethod(raw: string): TransactionPaymentMethod {
  return (
    matchEnumByLabel(
      raw,
      Object.values(TransactionPaymentMethod),
      TRANSACTION_PAYMENT_METHOD_LABELS
    ) ?? TransactionPaymentMethod.OTHER
  );
}

function cell(row: string[], index: number | undefined): string {
  return index === undefined ? "" : (row[index] ?? "").trim();
}

/** Missing required columns for a mapping (empty array means it can be imported). */
export function missingRequiredFields(mapping: CsvMapping): CsvField[] {
  return (["date", "name", "amount"] as CsvField[]).filter((field) => mapping[field] === undefined);
}

export function buildImportRows(
  table: CsvTable,
  mapping: CsvMapping,
  format: CsvFormat = detectFormat(table.headers)
): CsvImportResult {
  const rows: CsvImportRow[] = [];
  const errors: CsvImportResult["errors"] = [];
  let ignoredCount = 0;

  table.rows.slice(0, MAX_CSV_ROWS).forEach((row, index) => {
    const rowNumber = index + 2; // +1 for the header, +1 for 1-based numbering
    const warnings: string[] = [];

    const name = restoreFormulaPrefix(cell(row, mapping.name)).slice(0, MAX_NAME_LENGTH);
    const date = parseCsvDate(cell(row, mapping.date));
    const signedAmount = parseCsvAmount(cell(row, mapping.amount));

    if (!name) return errors.push({ rowNumber, message: "Nome vazio" });
    if (!date) return errors.push({ rowNumber, message: "Data inválida" });
    if (!Number.isFinite(signedAmount) || signedAmount === 0) {
      return errors.push({ rowNumber, message: "Valor inválido ou ambíguo" });
    }

    let type = parseType(cell(row, mapping.type));
    let paymentMethod = parsePaymentMethod(cell(row, mapping.paymentMethod));

    if (format === "nubank-card") {
      // Card statements list purchases as positive values; payments and refunds are negative.
      if (signedAmount < 0) {
        ignoredCount++;
        return;
      }
      type = TransactionType.EXPENSE;
      paymentMethod = TransactionPaymentMethod.CREDIT_CARD;
    } else if (!type) {
      type = signedAmount < 0 ? TransactionType.EXPENSE : TransactionType.DEPOSIT;
      warnings.push("Tipo deduzido pelo sinal do valor");
    }

    const rawTags = cell(row, mapping.tags);
    rows.push({
      rowNumber,
      name,
      amount: Math.abs(signedAmount),
      type,
      category: parseCategory(cell(row, mapping.category), name),
      paymentMethod,
      date,
      tags: rawTags
        ? rawTags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
        : [],
      warnings,
    });
  });

  return { rows, errors, ignoredCount };
}

function normalizeName(name: string): string {
  return normalizeHeader(name);
}

export function duplicateKey(row: { date: string; amount: number; type: string; name: string }): string {
  return `${row.date}|${Math.round(row.amount * 100)}|${row.type}|${normalizeName(row.name)}`;
}

/**
 * Returns the row numbers that duplicate an existing transaction or an earlier
 * row of the same file. A client-side check, not a guarantee against concurrent imports.
 */
export function findDuplicateRows(
  rows: CsvImportRow[],
  existing: { date: Date; amount: number; type: string; name: string }[]
): Set<number> {
  const toIso = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  const seen = new Set(
    existing.map((transaction) =>
      duplicateKey({ ...transaction, date: toIso(new Date(transaction.date)) })
    )
  );
  const duplicates = new Set<number>();

  for (const row of rows) {
    const key = duplicateKey(row);
    if (seen.has(key)) duplicates.add(row.rowNumber);
    seen.add(key);
  }

  return duplicates;
}
