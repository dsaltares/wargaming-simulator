import { decodeJson } from "@wargaming/core/codec.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SendResult } from "#/email/email.ts";
import { RESEND_URL } from "#/email/resend-email.ts";
import { ResendRequestSchema } from "#/email/resend-schemas.ts";
import { createSendEmail } from "#/email/send-email.ts";
import { resetPasswordEmail } from "#/email/templates.ts";

const LINK = "https://wargames.example/reset-password/token-abc";
const FROM = "Wargaming Simulator <noreply@wargames.example>";
const SETTINGS = { resendApiKey: "key1", emailFrom: FROM };

type SentRequest = { url: string; init: RequestInit };

function sentResponse(): Response {
  return new Response('{"id":"email-1"}', { status: 200 });
}

function sendWith(fetchStub: typeof fetch) {
  const errors: string[] = [];
  const printed: string[] = [];
  const sendEmail = createSendEmail(SETTINGS, {
    print: (message) => printed.push(message),
    logError: (message) => errors.push(message),
    fetch: fetchStub,
  });
  const send = () => sendEmail({ to: "ana@example.com", ...resetPasswordEmail(LINK) });
  return { send, errors, printed };
}

function expectFailureLoggedOnce(result: SendResult, errors: string[], reason: string) {
  expect(result.ok).toBe(false);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(reason);
  expect(errors[0]).not.toContain(LINK);
  expect(errors[0]).not.toContain("https://");
}

describe("sending through Resend", () => {
  it("[email.send#request] posts one request with the key, sender, recipient, subject, HTML and text", async () => {
    const requests: SentRequest[] = [];
    const { send, printed } = sendWith((input, options) => {
      requests.push({ url: String(input), init: options ?? {} });
      return Promise.resolve(sentResponse());
    });

    expect(await send()).toEqual({ ok: true });

    expect(requests).toHaveLength(1);
    const { url, init } = requests[0] ?? { url: "", init: {} };
    expect(url).toBe(RESEND_URL);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer key1");
    const body = decodeJson(ResendRequestSchema, String(init.body));
    const email = resetPasswordEmail(LINK);
    expect(body).toEqual({
      ok: true,
      value: {
        from: FROM,
        to: ["ana@example.com"],
        subject: "Reset your password",
        html: email.html,
        text: email.text,
      },
    });
    expect(printed).toEqual([]);
  });
});

describe("email.failure: a failed send is returned and logged once, without the link", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("when Resend refuses it", async () => {
    const { send, errors } = sendWith(() =>
      Promise.resolve(
        new Response('{"name":"internal_server_error","message":"Boom"}', { status: 500 }),
      ),
    );
    expectFailureLoggedOnce(await send(), errors, "500");
  });

  it("when Resend can't be reached", async () => {
    const { send, errors } = sendWith(() => Promise.reject(new TypeError("fetch failed")));
    expectFailureLoggedOnce(await send(), errors, "fetch failed");
  });

  it("when Resend doesn't answer within 10 seconds", async () => {
    const { send, errors } = sendWith(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const sending = send();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(errors).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expectFailureLoggedOnce(await sending, errors, "10 seconds");
  });
});
