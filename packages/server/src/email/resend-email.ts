import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import type { Email, Log, SendEmail, SendResult } from "./email.ts";
import { ResendErrorSchema, ResendRequestSchema, ResendSentSchema } from "./resend-schemas.ts";

export const RESEND_URL = "https://api.resend.com/emails";
export const RESEND_TIMEOUT_MS = 10_000;

export type ResendOptions = { apiKey: string; from: string; logError: Log; fetch: typeof fetch };

// req: email.send
// req: email.failure
/** Posts each email to Resend's API, giving up after 10 seconds. Failures are logged without the email. */
export function createResendEmail(options: ResendOptions): SendEmail {
  return async (email) => {
    const result = await post(options, email);
    if (!result.ok) {
      options.logError(`Email "${email.subject}" to ${email.to} not sent: ${result.reason}`);
    }
    return result;
  };
}

async function post(options: ResendOptions, email: Email): Promise<SendResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS);
  try {
    const response = await options.fetch(RESEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${options.apiKey}`, "content-type": "application/json" },
      body: encodeJson(ResendRequestSchema, { ...email, from: options.from, to: [email.to] }),
      signal: controller.signal,
    });
    return readAnswer(response.status, await response.text());
  } catch (error) {
    return {
      ok: false,
      reason: controller.signal.aborted
        ? `Resend didn't answer within ${RESEND_TIMEOUT_MS / 1000} seconds`
        : `Resend couldn't be reached: ${errorMessage(error)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function readAnswer(status: number, body: string): SendResult {
  if (status >= 200 && status < 300) {
    return decodeJson(ResendSentSchema, body).ok
      ? { ok: true }
      : { ok: false, reason: `Resend answered ${status} with an unexpected body` };
  }
  const error = decodeJson(ResendErrorSchema, body);
  return {
    ok: false,
    reason: error.ok
      ? `Resend answered ${status}: ${error.value.message}`
      : `Resend answered ${status}`,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
