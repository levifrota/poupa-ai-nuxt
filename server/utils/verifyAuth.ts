import type { H3Event } from "h3";
import { createError, getHeader } from "h3";
import { getAdminAuth } from "~/server/utils/firebaseAdmin.js";

/**
 * Verifies the Firebase ID token sent by the client in the `Authorization:
 * Bearer <token>` header and returns the authenticated user's uid. Used by
 * server routes (e.g. invoice import) that must be scoped to the logged-in
 * user, unlike the Telegram webhook (which is validated by a shared secret
 * instead, since there's no Firebase-authenticated user on that side).
 *
 * Throws a 401 H3 error if the header is missing or the token is invalid/expired.
 */
export async function requireAuthUserId(event: H3Event): Promise<string> {
  const authHeader = getHeader(event, "authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : undefined;

  if (!token) {
    throw createError({ statusCode: 401, statusMessage: "Não autenticado" });
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return decoded.uid;
  } catch {
    throw createError({ statusCode: 401, statusMessage: "Token de autenticação inválido" });
  }
}
