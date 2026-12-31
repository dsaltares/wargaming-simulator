import { decodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";
import { AUTH_BASE_PATH } from "./auth.ts";
import {
  CONNECTION_ADDRESS_HEADER,
  EMAIL_REFUSED_HEADER,
  type EmailKind,
  type EmailLimits,
} from "./limits.ts";

const SIGN_UP_PATH = `${AUTH_BASE_PATH}/sign-up/email`;
const EMAIL_REQUESTS = new Map<string, EmailKind>([
  [SIGN_UP_PATH, "confirmation"],
  [`${AUTH_BASE_PATH}/send-verification-email`, "confirmation"],
  [`${AUTH_BASE_PATH}/request-password-reset`, "reset"],
]);
const EmailBodySchema = z.object({ email: z.string() });

export type AuthRequestResult = { refused: false; request: Request } | { refused: true };

// req: account.limits
// req: account.limits-total
/**
 * The request Better Auth is given: with the connection's address, and counted against the
 * address it asks emails for. Over that limit a sign-up goes on without an email, and the others
 * are refused.
 */
export async function authRequest(
  request: Request,
  connectionAddress: string,
  limits: EmailLimits,
): Promise<AuthRequestResult> {
  const headers = new Headers(request.headers);
  headers.set(CONNECTION_ADDRESS_HEADER, connectionAddress);
  headers.delete(EMAIL_REFUSED_HEADER);
  if (!(await withinEmailLimit(request, limits))) {
    if (new URL(request.url).pathname !== SIGN_UP_PATH) {
      return { refused: true };
    }
    headers.set(EMAIL_REFUSED_HEADER, "1");
  }
  return { refused: false, request: new Request(request, { headers }) };
}

async function withinEmailLimit(request: Request, limits: EmailLimits): Promise<boolean> {
  const kind = EMAIL_REQUESTS.get(new URL(request.url).pathname);
  if (request.method !== "POST" || kind === undefined) {
    return true;
  }
  const body = decodeJson(EmailBodySchema, await request.clone().text());
  return body.ok ? limits.allowRequest(kind, body.value.email) : true;
}
