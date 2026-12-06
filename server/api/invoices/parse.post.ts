import { createError, defineEventHandler, readBody } from "h3";
import { buildGeminiPartsRequest, callGemini, extractGeminiText } from "~/lib/gemini.js";
import {
  buildInvoiceTransactionsPrompt,
  parseGeminiInvoiceTransactionsJson,
  MAX_INVOICE_TEXT_LENGTH,
  type ParsedInvoiceTransaction,
} from "~/lib/parseInvoiceTransaction.js";
import { requireAuthUserId } from "~/server/utils/verifyAuth.js";

interface ParseInvoiceRequestBody {
  text?: string;
}

interface ParseInvoiceResponse {
  transactions: ParsedInvoiceTransaction[];
  invalidCount: number;
}

/**
 * Receives ONLY the already client-side-filtered invoice text (never the
 * original PDF/image) and asks Gemini to extract the list of transactions.
 * Never logs or persists the invoice text, on success or failure.
 */
export default defineEventHandler(async (event): Promise<ParseInvoiceResponse> => {
  await requireAuthUserId(event);

  const body = await readBody<ParseInvoiceRequestBody>(event);
  const text = body?.text?.trim();

  if (!text) {
    throw createError({ statusCode: 400, statusMessage: "Nenhum texto de fatura foi enviado" });
  }
  if (text.length > MAX_INVOICE_TEXT_LENGTH) {
    throw createError({ statusCode: 400, statusMessage: "Texto da fatura excede o tamanho máximo permitido" });
  }

  const config = useRuntimeConfig(event);
  const apiKey = config.geminiApiKey;
  if (!apiKey) {
    throw createError({ statusCode: 500, statusMessage: "IA não configurada no servidor" });
  }

  const referenceYear = String(new Date().getFullYear());
  const prompt = buildInvoiceTransactionsPrompt(text, referenceYear);

  try {
    const response = await callGemini(apiKey, buildGeminiPartsRequest([{ text: prompt }]));
    const rawText = extractGeminiText(response);
    return parseGeminiInvoiceTransactionsJson(rawText);
  } catch {
    // Never leak internal error details (could echo back parts of the prompt).
    throw createError({
      statusCode: 502,
      statusMessage: "Não foi possível processar a fatura. Tente novamente.",
    });
  }
});
