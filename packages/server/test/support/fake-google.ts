import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_SETTINGS = {
  clientId: "test-client.apps.googleusercontent.com",
  clientSecret: "test-google-client-secret",
};

const ProfileSchema = z.object({
  /** Google's ID for the account, the ID token's `sub`. */
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  name: z.string(),
  picture: z.string(),
});
const AnswerSchema = z.union([ProfileSchema, z.object({ error: z.number() })]);

export type GoogleProfile = z.output<typeof ProfileSchema>;
/** What Google answers when the server exchanges a code: a profile's tokens, or an error status. */
export type GoogleAnswer = z.output<typeof AnswerSchema>;

export type FakeGoogle = {
  /** Every token it has answered with, in order. */
  tokens: string[];
  /** Holds the next `count` answers until the last of them is asked for, so they arrive at once. */
  answerTogether: (count: number) => void;
  restore: () => void;
};

const SECONDS_PER_HOUR = 3600;
/** The hostnames of Google's servers, which no test may reach. */
export const GOOGLE_HOST = /(^|\.)(google|googleapis|gstatic)\.com$/;

/**
 * The code Google's page would send back to the app, which makes the fake answer with `answer`. The answer
 * travels in the code, so a server in another process needs nothing else to fake it.
 */
export function googleCode(answer: GoogleAnswer): string {
  return Buffer.from(encodeJson(AnswerSchema, answer)).toString("base64url");
}

/**
 * Replaces `globalThis.fetch` so requests to Google's token address get the answer their code names, and
 * any other request to Google fails; every other request goes through.
 */
export function installFakeGoogle(): FakeGoogle {
  const realFetch = globalThis.fetch;
  const tokens: string[] = [];
  const held = heldAnswers();
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (request.url !== GOOGLE_TOKEN_URL) {
      if (GOOGLE_HOST.test(new URL(request.url).hostname)) {
        throw new Error(`The fake Google doesn't answer ${request.url}`);
      }
      return realFetch(input, init);
    }
    const form = new URLSearchParams(await request.text());
    await held.wait();
    return tokenResponse(form, tokens);
  };
  return {
    tokens,
    answerTogether: held.hold,
    restore: () => {
      globalThis.fetch = realFetch;
    },
  };
}

function heldAnswers() {
  let left = 0;
  let waiting: (() => void)[] = [];
  return {
    hold: (count: number) => {
      left = count;
    },
    wait: (): Promise<void> => {
      if (left === 0) {
        return Promise.resolve();
      }
      left--;
      const answered = new Promise<void>((resolve) => waiting.push(resolve));
      if (left === 0) {
        for (const resolve of waiting) {
          resolve();
        }
        waiting = [];
      }
      return answered;
    },
  };
}

function tokenResponse(form: URLSearchParams, tokens: string[]): Response {
  const answer = decodeJson(
    AnswerSchema,
    Buffer.from(form.get("code") ?? "", "base64url").toString(),
  );
  if (!answer.ok) {
    return jsonAnswer({ error: "invalid_grant" }, 400);
  }
  if ("error" in answer.value) {
    return jsonAnswer({ error: "server_error" }, answer.value.error);
  }
  const profile = answer.value;
  const answered = {
    access_token: `fake-access-token-${crypto.randomUUID()}`,
    refresh_token: `fake-refresh-token-${crypto.randomUUID()}`,
    id_token: idToken(profile, form.get("client_id") ?? ""),
  };
  tokens.push(answered.access_token, answered.refresh_token, answered.id_token);
  return jsonAnswer(
    {
      ...answered,
      expires_in: SECONDS_PER_HOUR,
      scope:
        "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
      token_type: "Bearer",
    },
    200,
  );
}

function jsonAnswer(body: Record<string, unknown>, status: number): Response {
  return new Response(encodeJson(z.record(z.string(), z.unknown()), body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Unsigned: Better Auth doesn't check the signature of a token it fetched from Google itself (design §7). */
function idToken(profile: GoogleProfile, clientId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "https://accounts.google.com",
    aud: clientId,
    sub: profile.id,
    email: profile.email,
    email_verified: profile.verified,
    name: profile.name,
    picture: profile.picture,
    iat: now,
    exp: now + SECONDS_PER_HOUR,
    jti: crypto.randomUUID(),
  };
  const part = (value: object) => Buffer.from(encodeJson(z.unknown(), value)).toString("base64url");
  return `${part({ alg: "RS256", kid: "fake", typ: "JWT" })}.${part(payload)}.fake-signature`;
}
