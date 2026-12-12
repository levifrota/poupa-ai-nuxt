const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GeminiPart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

export interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

export interface GeminiRequestBody {
  contents: GeminiContent[];
  systemInstruction?: {
    parts: GeminiPart[];
  };
  generationConfig?: {
    maxOutputTokens?: number;
    temperature?: number;
  };
}

export interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: GeminiPart[];
    };
  }[];
}

/**
 * Converts our internal ChatMessage list into the Gemini `generateContent`
 * request body: the "system" message (if present) becomes `systemInstruction`,
 * "assistant" messages become role "model", and everything else becomes "user".
 */
export function buildGeminiRequestBody(messages: ChatMessage[]): GeminiRequestBody {
  const systemMessage = messages.find((message) => message.role === "system");

  const contents: GeminiContent[] = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

  return {
    contents,
    ...(systemMessage && {
      systemInstruction: { parts: [{ text: systemMessage.content }] },
    }),
  };
}

/**
 * Builds a one-shot (no chat history, no system message) Gemini request body
 * from a raw list of parts. Used for single-purpose extraction calls (e.g.
 * the Telegram bot's text/voice transaction parsing) instead of a
 * multi-turn conversation.
 */
export function buildGeminiPartsRequest(parts: GeminiPart[]): GeminiRequestBody {
  return {
    contents: [{ role: "user", parts }],
  };
}

/**
 * Extracts the generated text from a Gemini `generateContent` response,
 * throwing a friendly error if the response has no usable content.
 */
export function extractGeminiText(response: GeminiResponse): string {
  const text = response.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .join("");

  if (!text) {
    throw new Error("Resposta vazia da IA. Tente novamente.");
  }

  return text;
}

export class GeminiApiError extends Error {
  constructor(public readonly status: number, detail: string) {
    super(`Gemini API respondeu com status ${status}: ${detail}`);
  }
}

const RETRYABLE_STATUSES = new Set([429, 500, 503]);
const MAX_GEMINI_ATTEMPTS = 3;

/**
 * Calls the Gemini `generateContent` REST endpoint, retrying transient
 * overload errors (429/500/503) with a short backoff.
 */
export async function callGemini(
  apiKey: string,
  body: GeminiRequestBody
): Promise<GeminiResponse> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(GEMINI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
    });

    if (response.ok) {
      return response.json();
    }

    if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_GEMINI_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      continue;
    }

    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new GeminiApiError(response.status, detail);
  }
}
