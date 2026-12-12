import { TransactionCategory } from "~/constants/transactions.js";
import { CATEGORY_KEYWORDS } from "~/lib/parseVoiceTransaction.js";

/**
 * Rule-based parser for credit card invoice text. It runs entirely in the
 * browser: no invoice text is ever sent to a server or to an AI provider.
 */

export interface ParsedInvoiceTransaction {
  name: string;
  amount: number;
  /** ISO date ("YYYY-MM-DD"). */
  date: string;
  category: TransactionCategory;
}

export interface ParseInvoiceTransactionsResult {
  transactions: ParsedInvoiceTransaction[];
  /** Lines that looked like transactions but could not be read (bad date/amount). */
  invalidCount: number;
  /** Lines recognised but deliberately skipped (credits, payments, totals, fees). */
  ignoredCount: number;
}

/** Guards that keep CPU and memory bounded for huge or hostile PDFs. */
export const MAX_INVOICE_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_INVOICE_PAGES = 30;
export const MAX_INVOICE_LINES = 5000;
const MAX_LINE_LENGTH = 200;
const MAX_NAME_LENGTH = 80;

const CPF_PATTERN = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const CARD_NUMBER_PATTERN = /\b\d{4}[\s.-]?\d{4}[\s.-]?\d{4}[\s.-]?\d{4}\b/;
const MASKED_CARD_TOKEN = /(?:[•*xX]{4}[\s.-]?)+\d{4}/g;
const SENSITIVE_KEYWORDS_PATTERN =
  /\b(cpf|endere[cç]o|titular|cep|portador|nascimento)\b/i;

const IGNORED_DESCRIPTION_PATTERN =
  /\b(pagamento|pgto|pagto|total|subtotal|saldo|encargos|juros|multa|estorno|cr[eé]dito|anuidade diferenciada|fatura anterior|limite)\b/i;

const MONTHS: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6,
  jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
};

// "15/08", "15/08/2026", "15 AGO" at the start of a line (after an optional bullet).
const LINE_START_PATTERN =
  /^[^\p{L}\p{N}]*(?:(\d{2})\/(\d{2})(?:\/(\d{2}|\d{4}))?|(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?)\s+(.*)$/iu;

// Amount at the end of the line: "45,90", "R$ 1.234,56", "45,90-" (trailing minus = credit).
const LINE_END_AMOUNT_PATTERN =
  /^(.*?)\s+(?:R\$\s*)?(-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+\.\d{2})(-?)\s*$/;

const INSTALLMENT_PATTERN = /\s+(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})$/i;

const EXTRA_CATEGORY_KEYWORDS: Partial<Record<TransactionCategory, string[]>> = {
  [TransactionCategory.FOOD]: ["ifood", "rappi", "mcdonalds", "burger", "pizza", "acougue", "açougue", "atacadao", "atacadão"],
  [TransactionCategory.TRANSPORTATION]: ["99", "posto", "shell", "ipiranga", "estacionamento", "pedagio", "pedágio", "sem parar"],
  [TransactionCategory.ENTERTAINMENT]: ["spotify", "disney", "hbo", "prime video", "steam"],
  [TransactionCategory.HEALTH]: ["drogaria", "drogasil", "droga raia", "pague menos", "hospital", "clinica", "clínica"],
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const categoryMatchers: [TransactionCategory, RegExp][] = (
  Object.values(TransactionCategory) as TransactionCategory[]
)
  .filter((category) => category !== TransactionCategory.OTHER && category !== TransactionCategory.SALARY)
  .map((category) => {
    const keywords = [
      ...(CATEGORY_KEYWORDS[category] ?? []),
      ...(EXTRA_CATEGORY_KEYWORDS[category] ?? []),
    ];
    const source = keywords.map(escapeRegExp).join("|");
    return [category, new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${source})(?:$|[^\\p{L}\\p{N}])`, "iu")] as [
      TransactionCategory,
      RegExp,
    ];
  });

export function categorizeInvoiceDescription(description: string): TransactionCategory {
  for (const [category, matcher] of categoryMatchers) {
    if (matcher.test(description)) return category;
  }
  return TransactionCategory.OTHER;
}

/** Parses "1.234,56" or "1234.56" into a number; returns NaN when ambiguous or invalid. */
export function parseInvoiceAmount(raw: string): number {
  const value = raw.replace(/^-/, "");
  if (value.includes(",")) {
    return Number(value.replace(/\./g, "").replace(",", "."));
  }
  return Number(value);
}

function toIsoDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Invoices rarely repeat the year. A date more than ~45 days in the future
 * relative to `referenceDate` belongs to the previous year (e.g. a December
 * purchase on a January invoice).
 */
function resolveDate(
  day: number,
  month: number,
  rawYear: string | undefined,
  referenceDate: Date
): string | undefined {
  if (rawYear) {
    const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
    return toIsoDate(year, month, day);
  }

  const year = referenceDate.getFullYear();
  const candidate = toIsoDate(year, month, day);
  if (!candidate) return undefined;

  const candidateTime = new Date(`${candidate}T00:00:00`).getTime();
  const limit = referenceDate.getTime() + 45 * 24 * 60 * 60 * 1000;
  return candidateTime > limit ? toIsoDate(year - 1, month, day) : candidate;
}

function cleanDescription(description: string): string {
  return description
    .replace(MASKED_CARD_TOKEN, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH);
}

/**
 * Extracts expense lines from invoice text. Lines carrying CPF, card numbers
 * or personal-data keywords are discarded; card masks inside a purchase line
 * are stripped from the description.
 */
export function parseInvoiceText(
  rawText: string,
  referenceDate: Date = new Date()
): ParseInvoiceTransactionsResult {
  const transactions: ParsedInvoiceTransaction[] = [];
  let invalidCount = 0;
  let ignoredCount = 0;

  const lines = rawText.split(/\r?\n/, MAX_INVOICE_LINES);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length > MAX_LINE_LENGTH) continue;
    if (CPF_PATTERN.test(line) || CARD_NUMBER_PATTERN.test(line)) continue;
    if (SENSITIVE_KEYWORDS_PATTERN.test(line)) continue;

    const start = LINE_START_PATTERN.exec(line);
    if (!start) continue;

    const [, numericDay, numericMonth, rawYear, textDay, monthName, rawRemainder] = start;
    // Some layouts print the installment counter after the amount ("39,90 01/12").
    const trailing = INSTALLMENT_PATTERN.exec(rawRemainder ?? "");
    const trailingInstallment =
      trailing && /\d[,.]\d{2}$/.test((rawRemainder ?? "").slice(0, trailing.index))
        ? trailing
        : undefined;
    const remainder = trailingInstallment
      ? (rawRemainder ?? "").slice(0, trailingInstallment.index)
      : rawRemainder;
    const end = LINE_END_AMOUNT_PATTERN.exec(remainder ?? "");
    if (!end) continue;

    const [, rawDescription, rawAmount, trailingMinus] = end;
    const isCredit = rawAmount.startsWith("-") || trailingMinus === "-";

    let description = cleanDescription(rawDescription);
    if (!description) {
      invalidCount++;
      continue;
    }

    if (isCredit || IGNORED_DESCRIPTION_PATTERN.test(description)) {
      ignoredCount++;
      continue;
    }

    const day = Number(numericDay ?? textDay);
    const month = numericMonth ? Number(numericMonth) : MONTHS[monthName!.toLowerCase()];
    const date = resolveDate(day, month, rawYear, referenceDate);
    const amount = parseInvoiceAmount(rawAmount);

    if (!date || !Number.isFinite(amount) || amount <= 0) {
      invalidCount++;
      continue;
    }

    const installment = trailingInstallment ?? INSTALLMENT_PATTERN.exec(description);
    if (installment) {
      const current = Number(installment[1]);
      const total = Number(installment[2]);
      if (current >= 1 && total >= current) {
        const base = trailingInstallment
          ? description
          : description.slice(0, installment.index).trim();
        description = `${base} (${current}/${total})`;
      }
    }

    transactions.push({
      name: description,
      amount,
      date,
      category: categorizeInvoiceDescription(description),
    });
  }

  return { transactions, invalidCount, ignoredCount };
}
