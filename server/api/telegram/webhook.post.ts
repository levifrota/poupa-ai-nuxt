import { timingSafeEqual } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { buildGeminiPartsRequest, callGemini, extractGeminiText, GeminiApiError } from "~/lib/gemini.js";
import {
  buildTelegramConfirmationText,
  buildTelegramTransactionPrompt,
  buildTelegramVoiceTransactionPrompt,
  getSaoPauloDateString,
  isExpired,
  TELEGRAM_PENDING_TTL_MS,
  parseGeminiTransactionJson,
  parseTelegramCallbackData,
  resolveTelegramTransactionDate,
  buildTelegramConfirmCallbackData,
  buildTelegramCancelCallbackData,
  type ParsedTelegramTransaction,
} from "~/lib/telegramTransaction.js";
import { TransactionPaymentMethod } from "~/constants/transactions.js";
import { getAdminFirestore } from "~/server/utils/firebaseAdmin.js";
import {
  answerTelegramCallbackQuery,
  downloadTelegramFileAsBase64,
  editTelegramMessageText,
  sendTelegramMessage,
} from "~/server/utils/telegramApi.js";

const MAX_MESSAGE_TEXT_LENGTH = 500;

interface TelegramUpdate {
  message?: {
    message_id: number;
    chat: { id: number };
    text?: string;
    voice?: { file_id: string };
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: { message_id: number; chat: { id: number } };
  };
}

function isValidSecretToken(received: string | undefined, expected: string): boolean {
  if (!received) return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(receivedBuffer, expectedBuffer);
}

async function handleStartCommand(
  botToken: string,
  chatId: number,
  text: string
): Promise<void> {
  const db = getAdminFirestore();
  const code = text.split(" ")[1]?.trim().toUpperCase();

  if (!code) {
    await sendTelegramMessage(
      botToken,
      chatId,
      "👋 Para vincular sua conta, gere um código em Configurações no Poupa.ai e envie /start <código> aqui."
    );
    return;
  }

  const codeDocRef = db.collection("telegramLinkCodes").doc(code);
  const linkRef = db.collection("telegramLinks").doc(String(chatId));

  // Wrapped in a transaction so two concurrent `/start <code>` calls for the
  // same code can't both pass validation and both link — Firestore retries
  // the losing transaction, which re-reads the (now-deleted) code doc and
  // fails validation on the retry.
  const isCodeValid = await db.runTransaction(async (tx) => {
    const codeDoc = await tx.get(codeDocRef);
    const codeData = codeDoc.data();

    if (!codeDoc.exists || !codeData || isExpired((codeData.expiresAt as Timestamp).toDate())) {
      return false;
    }

    tx.set(linkRef, {
      uid: codeData.uid,
      linkedAt: FieldValue.serverTimestamp(),
    });
    tx.delete(codeDocRef);
    return true;
  });

  if (!isCodeValid) {
    await sendTelegramMessage(botToken, chatId, "❌ Código inválido ou expirado.");
    return;
  }

  await sendTelegramMessage(
    botToken,
    chatId,
    "✅ Conta vinculada com sucesso! Agora envie uma mensagem de texto ou um áudio descrevendo uma transação para registrá-la."
  );
}

async function parseTransactionFromMessage(
  geminiApiKey: string,
  botToken: string,
  message: NonNullable<TelegramUpdate["message"]>
): Promise<ParsedTelegramTransaction> {
  const referenceDate = getSaoPauloDateString();

  if (message.voice) {
    const audioBase64 = await downloadTelegramFileAsBase64(botToken, message.voice.file_id);
    const request = buildGeminiPartsRequest([
      { text: buildTelegramVoiceTransactionPrompt(referenceDate) },
      { inline_data: { mime_type: "audio/ogg", data: audioBase64 } },
    ]);
    const response = await callGemini(geminiApiKey, request);
    return parseGeminiTransactionJson(extractGeminiText(response));
  }

  const text = (message.text ?? "").slice(0, MAX_MESSAGE_TEXT_LENGTH);
  const request = buildGeminiPartsRequest([{ text: buildTelegramTransactionPrompt(text, referenceDate) }]);
  const response = await callGemini(geminiApiKey, request);
  return parseGeminiTransactionJson(extractGeminiText(response));
}

async function handleTransactionMessage(
  geminiApiKey: string,
  botToken: string,
  chatId: number,
  message: NonNullable<TelegramUpdate["message"]>
): Promise<void> {
  const db = getAdminFirestore();
  const linkDoc = await db.collection("telegramLinks").doc(String(chatId)).get();
  const linkData = linkDoc.data();

  if (!linkDoc.exists || !linkData) {
    await sendTelegramMessage(
      botToken,
      chatId,
      "🔒 Você ainda não vinculou sua conta. Gere um código em Configurações no Poupa.ai e envie /start <código>."
    );
    return;
  }

  if (!message.text && !message.voice) {
    await sendTelegramMessage(
      botToken,
      chatId,
      "🤔 Não entendi esse tipo de mensagem. Envie um texto ou áudio descrevendo a transação."
    );
    return;
  }

  if (!geminiApiKey) {
    console.error("NUXT_GEMINI_API_KEY não está configurada no ambiente do servidor.");
  }

  let parsed: ParsedTelegramTransaction;
  try {
    parsed = await parseTransactionFromMessage(geminiApiKey, botToken, message);
  } catch (error) {
    console.error("Erro ao interpretar transação via Telegram:", error);
    if (error instanceof GeminiApiError || !geminiApiKey) {
      await sendTelegramMessage(
        botToken,
        chatId,
        "⚠️ O serviço de IA está indisponível no momento. Tente novamente em instantes."
      );
      return;
    }
    await sendTelegramMessage(
      botToken,
      chatId,
      '⚠️ Não consegui entender essa transação. Tente descrever novamente com o valor e o tipo (ex: "gastei 50 reais no mercado").'
    );
    return;
  }

  // Housekeeping: drop this chat's unconfirmed transactions older than the retention limit.
  const stalePending = await db
    .collection("telegramPendingTransactions")
    .where("chatId", "==", chatId)
    .get();
  await Promise.all(
    stalePending.docs
      .filter((doc) => {
        const createdAt: Date | undefined = doc.data().createdAt?.toDate?.();
        return createdAt && isExpired(new Date(createdAt.getTime() + TELEGRAM_PENDING_TTL_MS));
      })
      .map((doc) => doc.ref.delete())
  );

  // `expiresAt` backs a Firestore TTL policy (collection `telegramPendingTransactions`,
  // field `expiresAt`) that removes abandoned records even if the chat goes silent.
  const pendingRef = await db.collection("telegramPendingTransactions").add({
    uid: linkData.uid,
    chatId,
    ...parsed,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + TELEGRAM_PENDING_TTL_MS),
  });

  await sendTelegramMessage(botToken, chatId, buildTelegramConfirmationText(parsed), {
    inlineKeyboard: [
      [
        { text: "✅ Confirmar", callback_data: buildTelegramConfirmCallbackData(pendingRef.id) },
        { text: "❌ Cancelar", callback_data: buildTelegramCancelCallbackData(pendingRef.id) },
      ],
    ],
  });
}

async function handleCallbackQuery(
  botToken: string,
  callbackQuery: NonNullable<TelegramUpdate["callback_query"]>
): Promise<void> {
  const chatId = callbackQuery.message?.chat?.id;
  const messageId = callbackQuery.message?.message_id;
  const parsedCallback = callbackQuery.data ? parseTelegramCallbackData(callbackQuery.data) : undefined;

  if (!chatId || !messageId || !parsedCallback) {
    await answerTelegramCallbackQuery(botToken, callbackQuery.id);
    return;
  }

  const db = getAdminFirestore();
  const pendingRef = db.collection("telegramPendingTransactions").doc(parsedCallback.pendingId);

  // Wrapped in a transaction so a duplicate/fast double-tap on the same
  // inline button can't read the pending doc twice and insert the
  // transaction twice before either delete completes.
  const result = await db.runTransaction(async (tx) => {
    const pendingDoc = await tx.get(pendingRef);
    const pending = pendingDoc.data();

    if (!pendingDoc.exists || !pending || pending.chatId !== chatId) {
      return { status: "not-found" as const };
    }

    const createdAt: Date | undefined = pending.createdAt?.toDate?.();
    if (createdAt && isExpired(new Date(createdAt.getTime() + TELEGRAM_PENDING_TTL_MS))) {
      tx.delete(pendingRef);
      return { status: "not-found" as const };
    }

    if (parsedCallback.action === "cancel") {
      tx.delete(pendingRef);
      return { status: "cancelled" as const };
    }

    const transactionRef = db
      .collection("users")
      .doc(pending.uid)
      .collection("transactions")
      .doc();

    tx.set(transactionRef, {
      name: pending.name,
      amount: pending.amount,
      type: pending.type,
      category: pending.category,
      paymentMethod: TransactionPaymentMethod.OTHER,
      date: Timestamp.fromDate(resolveTelegramTransactionDate(pending.date ?? null)),
      tags: [],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.delete(pendingRef);
    return { status: "confirmed" as const };
  });

  if (result.status === "not-found") {
    await answerTelegramCallbackQuery(botToken, callbackQuery.id, "Essa transação não existe mais.");
    await editTelegramMessageText(botToken, chatId, messageId, "⌛ Essa confirmação expirou.");
    return;
  }

  if (result.status === "cancelled") {
    await answerTelegramCallbackQuery(botToken, callbackQuery.id);
    await editTelegramMessageText(botToken, chatId, messageId, "❌ Lançamento cancelado.");
    return;
  }

  await answerTelegramCallbackQuery(botToken, callbackQuery.id, "Transação salva!");
  await editTelegramMessageText(botToken, chatId, messageId, "✅ Transação salva com sucesso!");
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig();
  const secretToken = getHeader(event, "x-telegram-bot-api-secret-token");

  if (!isValidSecretToken(secretToken, config.telegramWebhookSecret)) {
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }

  const update = await readBody<TelegramUpdate>(event);
  const botToken = config.telegramBotToken;

  try {
    if (update.callback_query) {
      await handleCallbackQuery(botToken, update.callback_query);
    } else if (update.message?.chat?.id) {
      const chatId = update.message.chat.id;
      if (update.message.text?.startsWith("/start")) {
        await handleStartCommand(botToken, chatId, update.message.text);
      } else {
        await handleTransactionMessage(config.geminiApiKey, botToken, chatId, update.message);
      }
    }
  } catch (error) {
    // Always resolve with 200 so Telegram doesn't retry-flood the webhook;
    // log for observability instead.
    console.error("Erro ao processar webhook do Telegram:", error);
  }

  return { ok: true };
});
