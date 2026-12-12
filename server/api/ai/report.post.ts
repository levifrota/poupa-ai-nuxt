import { createError, defineEventHandler, readBody } from "h3";
import { z } from "zod";
import { buildGeminiRequestBody, callGemini, extractGeminiText } from "~/lib/gemini.js";
import {
  MAX_REPORT_OUTPUT_TOKENS,
  MAX_REPORT_TRANSACTIONS,
  buildReportMessages,
  buildTruncationNotice,
  resolveReportTimeZone,
  validateReportRange,
  type ReportTransaction,
} from "~/lib/aiReport.js";
import { createRateLimiter } from "~/lib/rateLimiter.js";
import { getAdminFirestore } from "~/server/utils/firebaseAdmin.js";
import { requireAuthUserId } from "~/server/utils/verifyAuth.js";

const bodySchema = z.object({
  startDate: z.string().max(40),
  endDate: z.string().max(40),
  timeZone: z.string().max(64).optional(),
});

const limiter = createRateLimiter(10, 60 * 60 * 1000);

/**
 * Generates the AI report server-side so the Gemini key never reaches the browser.
 * Transactions are read with the Admin SDK for the authenticated uid only.
 */
export default defineEventHandler(async (event): Promise<{ report: string }> => {
  const uid = await requireAuthUserId(event);

  const parsed = bodySchema.safeParse(await readBody(event));
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Período inválido" });
  }

  const start = new Date(parsed.data.startDate);
  const end = new Date(parsed.data.endDate);
  const rangeError = validateReportRange(start, end);
  if (rangeError) {
    throw createError({ statusCode: 400, statusMessage: rangeError });
  }

  if (!limiter.tryConsume(uid)) {
    throw createError({
      statusCode: 429,
      statusMessage: "Limite de relatórios atingido. Tente novamente em alguns minutos.",
    });
  }

  const apiKey = useRuntimeConfig(event).geminiApiKey;
  if (!apiKey) {
    throw createError({ statusCode: 500, statusMessage: "IA não configurada no servidor" });
  }

  const timeZone = resolveReportTimeZone(parsed.data.timeZone);

  const endExclusive = new Date(end);
  endExclusive.setDate(endExclusive.getDate() + 1);

  try {
    const snapshot = await getAdminFirestore()
      .collection("users")
      .doc(uid)
      .collection("transactions")
      .where("date", ">=", start)
      .where("date", "<", endExclusive)
      .orderBy("date", "desc")
      .limit(MAX_REPORT_TRANSACTIONS + 1)
      .get();

    // One extra document tells us the period was cut off at the cap.
    const truncated = snapshot.docs.length > MAX_REPORT_TRANSACTIONS;
    const transactions: ReportTransaction[] = snapshot.docs.slice(0, MAX_REPORT_TRANSACTIONS).map((doc) => {
      const data = doc.data();
      return {
        date: data.date?.toDate?.() ?? new Date(),
        amount: data.amount,
        type: data.type,
        category: data.category,
      };
    });

    const body = buildGeminiRequestBody(buildReportMessages(transactions, start, end, { timeZone, truncated }));
    body.generationConfig = { maxOutputTokens: MAX_REPORT_OUTPUT_TOKENS, temperature: 0.4 };

    const response = await callGemini(apiKey, body);
    const report = extractGeminiText(response);
    const oldest = transactions[transactions.length - 1]?.date;
    // Appended server-side so the notice shows even if the model omits it.
    return {
      report: truncated && oldest ? `${report}\n\n> ${buildTruncationNotice(oldest, timeZone)}` : report,
    };
  } catch (error) {
    console.error("Erro ao gerar relatório de IA:", error instanceof Error ? error.message : "desconhecido");
    throw createError({
      statusCode: 502,
      statusMessage: "Não foi possível gerar o relatório. Tente novamente.",
    });
  }
});
