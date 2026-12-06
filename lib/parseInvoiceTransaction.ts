import { TransactionCategory } from "~/constants/transactions.js";

/**
 * A single expense parsed from a credit card invoice, already validated and
 * ready to be reviewed by the user before saving.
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
  invalidCount: number;
}

/** Maximum length (characters) of the already-filtered text sent to Gemini. */
export const MAX_INVOICE_TEXT_LENGTH = 20000;

const CPF_PATTERN = /\d{3}\.\d{3}\.\d{3}-\d{2}/;
const MASKED_CARD_PATTERN = /(?:\d{4}[\s.*x]){3}\d{2,4}|\*{4,}\s?\d{2,4}/i;
const SENSITIVE_KEYWORDS_PATTERN =
  /\b(cpf|endere[cç]o|titular|cep|portador|nome\s*:?\s*[a-zà-ú]+\s+[a-zà-ú]+)\b/i;

// Matches lines like "15/08  UBER * TRIP  45,90" or "15/08/2026 SUPERMERCADO 120.50".
// Intentionally not anchored to the start/end of the line: real invoices often
// add prefixes (bullets, installment markers) or suffixes (currency codes,
// installment counters like "01/12") around the date/description/amount.
// Also tolerates an optional "R$" right before the amount.
const TRANSACTION_LINE_PATTERN =
  /\d{2}\/\d{2}(?:\/\d{2,4})?\s+.+?\s+(?:R\$\s*)?-?\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)|\d{2}\/\d{2}(?:\/\d{2,4})?\s+.+?\s+(?:R\$\s*)?-?\d+\.\d{2}(?!\d)/;

/**
 * Strips out any line that could contain sensitive personal data (CPF,
 * address, cardholder name, masked card number) and keeps only lines that
 * look like an actual transaction ("DD/MM DESCRIPTION AMOUNT"). This is the
 * ONLY text ever sent to Gemini — minimizing what leaves the browser.
 */
export function filterInvoiceLines(rawText: string): string {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      if (CPF_PATTERN.test(line)) return false;
      if (MASKED_CARD_PATTERN.test(line)) return false;
      if (SENSITIVE_KEYWORDS_PATTERN.test(line)) return false;
      return TRANSACTION_LINE_PATTERN.test(line);
    })
    .join("\n");
}

/**
 * Builds the instruction prompt sent to Gemini to extract an array of
 * transactions from the already-filtered invoice lines.
 *
 * `referenceYear` is used to resolve the year for lines that only carry
 * day/month (e.g. "15/08"), since invoices rarely repeat the year on every line.
 */
export function buildInvoiceTransactionsPrompt(
  filteredText: string,
  referenceYear: string
): string {
  const categories = Object.values(TransactionCategory).join(", ");

  return `Você é um assistente que extrai lançamentos de uma fatura de cartão de crédito em português a partir de linhas de texto no formato "DATA DESCRIÇÃO VALOR".

Categorias válidas: ${categories}

Responda APENAS com um JSON (sem markdown, sem texto extra) no formato:
{"transactions": [{"name": string, "amount": number, "date": string, "category": string}]}

Regras:
- "amount" deve ser um número positivo (ex: 45.9), nunca uma string, mesmo que a linha use vírgula como separador decimal.
- "date" deve estar no formato "YYYY-MM-DD". As linhas trazem apenas dia/mês (ex: "15/08"); assuma o ano ${referenceYear}, a menos que a linha traga o ano explicitamente.
- "category" deve ser exatamente um dos valores válidos acima; se não tiver certeza, use "OTHER".
- Ignore linhas que não pareçam claramente um lançamento (ex: totais, subtotais, encargos, juros, "saldo anterior", "pagamento recebido").
- Se nenhuma linha puder ser interpretada como um lançamento válido, responda com {"transactions": []}.

Linhas da fatura:
${filteredText}`;
}

/**
 * Strips an optional ```json ... ``` markdown fence (Gemini frequently wraps
 * JSON responses in one, even when explicitly asked not to) before parsing.
 */
function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const jsonText = fenceMatch ? fenceMatch[1] : trimmed;

  try {
    return JSON.parse(jsonText);
  } catch {
    throw new Error("Não consegui entender a resposta da IA. Tente novamente.");
  }
}

function tryParseInvoiceTransaction(item: unknown): ParsedInvoiceTransaction | undefined {
  if (!item || typeof item !== "object") return undefined;
  const record = item as Record<string, unknown>;

  const name = typeof record.name === "string" ? record.name.trim() : "";
  const amount = typeof record.amount === "number" ? record.amount : NaN;
  const date = typeof record.date === "string" ? record.date : "";
  const rawCategory = record.category;

  if (!name) return undefined;
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  if (Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return undefined;

  const category = Object.values(TransactionCategory).includes(
    rawCategory as TransactionCategory
  )
    ? (rawCategory as TransactionCategory)
    : TransactionCategory.OTHER;

  return { name, amount, date, category };
}

/**
 * Parses and validates Gemini's raw text response into a list of
 * `ParsedInvoiceTransaction`. Items that are missing required fields or have
 * an invalid amount/date are silently discarded (counted in `invalidCount`)
 * instead of failing the whole import — the user still reviews/edits every
 * remaining row before confirming.
 */
export function parseGeminiInvoiceTransactionsJson(rawText: string): ParseInvoiceTransactionsResult {
  const payload = extractJsonPayload(rawText) as Record<string, unknown>;

  if (typeof payload.error === "string") {
    throw new Error(payload.error);
  }

  const rawTransactions = Array.isArray(payload.transactions) ? payload.transactions : [];

  const transactions: ParsedInvoiceTransaction[] = [];
  let invalidCount = 0;

  for (const item of rawTransactions) {
    const parsed = tryParseInvoiceTransaction(item);
    if (parsed) {
      transactions.push(parsed);
    } else {
      invalidCount++;
    }
  }

  return { transactions, invalidCount };
}
