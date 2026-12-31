import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import {
  USERNAME_RULES_MESSAGE,
  USERNAME_TAKEN_MESSAGE,
  UsernameSchema,
  WRONG_USERNAME_MESSAGE,
} from "@wargaming/core/model/username.ts";
import { z } from "zod";
import type { ApiClients } from "#/pages/api-provider.tsx";
import { createAppAuthClient } from "#/pages/auth-client.ts";
import { createAppTrpcClient } from "#/pages/trpc-client.ts";

export type FakeAccount = {
  email: string;
  password: string;
  username: string | null;
  /** Whether the address is confirmed; it is unless a test says otherwise. */
  confirmed?: boolean;
};

/** An email the fake server sent, to whom and about what. */
export type FakeEmail = { to: string; subject: string };

export type FakeApiOptions = {
  accounts?: FakeAccount[];
  /** The address of the account this browser starts signed in to. */
  signedInAs?: string;
  /** Every request fails as if the server couldn't be reached. */
  down?: boolean;
  /** Requests get no answer until `release()`, or until the client gives up. */
  held?: boolean;
  timeoutMs?: number;
  /** Requests, such as `POST /api/auth/sign-up/email`, that the server refuses with the given status. */
  refusals?: Record<string, number>;
  /** Reset tokens that still work, each with the address of its account. */
  resetTokens?: Record<string, string>;
};

/** The server's accounts API as browser tests of the pages see it, recording every request. */
export type FakeApi = {
  clients: ApiClients;
  /** Each request's method and path, such as `POST /api/auth/sign-in/email`. */
  requests: string[];
  /** Each request's whole URL, and its body. */
  outgoing: { url: string; body: string }[];
  signedInAs: () => string | null;
  /** The emails the server sent, in order. */
  emails: FakeEmail[];
  /** The accounts, including those created by signing up. */
  accounts: FakeAccount[];
  release: () => void;
  /** From now on every request fails as if the server couldn't be reached. */
  goDown: () => void;
};

const SignInBodySchema = z.object({ email: z.string(), password: z.string() });
const EmailBodySchema = z.object({ email: z.string() });
const UsernameBodySchema = z.object({ username: z.string() });

const ResetBodySchema = z.object({ token: z.string(), newPassword: z.string() });

const CONFIRM_SUBJECT = "Confirm your email address";
const AnySchema = z.unknown();

const FAR_FUTURE = "2099-01-01T00:00:00.000Z";

function json(status: number, body: unknown): Response {
  return new Response(encodeJson(AnySchema, body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A tRPC error as the server's fetch adapter answers it. */
function trpcError(status: number, code: string, message: string): Response {
  return json(status, { error: { message, code: -32000, data: { code, httpStatus: status } } });
}

function sessionBody(account: FakeAccount) {
  const user = {
    id: `user-${account.email}`,
    email: account.email,
    emailVerified: true,
    name: "",
    image: null,
    username: account.username,
    createdAt: FAR_FUTURE,
    updatedAt: FAR_FUTURE,
  };
  const session = {
    id: `session-${account.email}`,
    userId: user.id,
    token: "token",
    expiresAt: FAR_FUTURE,
    createdAt: FAR_FUTURE,
    updatedAt: FAR_FUTURE,
  };
  return { session, user };
}

function waitFor(gate: Promise<void>, signal: AbortSignal | null | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
    void gate.then(resolve);
  });
}

export function createFakeApi(options: FakeApiOptions = {}): FakeApi {
  // Copies, since resetting a password or choosing a username changes the account.
  const accounts = (options.accounts ?? []).map((account) => ({ ...account }));
  const resetTokens = new Map(Object.entries(options.resetTokens ?? {}));
  const requests: string[] = [];
  const outgoing: { url: string; body: string }[] = [];
  const emails: FakeEmail[] = [];
  let signedInAs = options.signedInAs ?? null;
  let down = options.down ?? false;
  let release = () => {};
  const gate = options.held
    ? new Promise<void>((resolve) => {
        release = resolve;
      })
    : Promise.resolve();

  const findAccount = (match: (account: FakeAccount) => boolean) => accounts.find(match);
  const routes: Record<string, (body: string) => Response> = {
    "GET /api/auth/get-session": () => {
      const account = findAccount(({ email }) => email === signedInAs);
      return json(200, account === undefined ? null : sessionBody(account));
    },
    "POST /api/auth/sign-in/email": (body) => {
      const sent = decodeJson(SignInBodySchema, body);
      const account = sent.ok
        ? findAccount(
            ({ email, password }) => email === sent.value.email && password === sent.value.password,
          )
        : undefined;
      if (account === undefined) {
        return json(401, {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: "Invalid email or password",
        });
      }
      if (account.confirmed === false) {
        return json(403, { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" });
      }
      signedInAs = account.email;
      return json(200, { redirect: false, token: "token", user: sessionBody(account).user });
    },
    "POST /api/auth/sign-up/email": (body) => {
      const sent = decodeJson(SignInBodySchema, body);
      if (!sent.ok) {
        return json(400, { code: "VALIDATION_ERROR" });
      }
      const { email, password } = sent.value;
      const taken = findAccount((account) => account.email === email) !== undefined;
      if (!taken) {
        accounts.push({ email, password, username: null, confirmed: false });
      }
      emails.push({ to: email, subject: taken ? "You already have an account" : CONFIRM_SUBJECT });
      return json(200, { token: null, user: { email, emailVerified: false } });
    },
    "POST /api/auth/request-password-reset": (body) => {
      const asked = decodeJson(EmailBodySchema, body);
      if (asked.ok && findAccount(({ email }) => email === asked.value.email) !== undefined) {
        emails.push({ to: asked.value.email, subject: "Reset your password" });
      }
      return json(200, {
        status: true,
        message: "If this email exists in our system, check your email for the reset link",
      });
    },
    "POST /api/auth/reset-password": (body) => {
      const reset = decodeJson(ResetBodySchema, body);
      const owner = reset.ok ? resetTokens.get(reset.value.token) : undefined;
      const account = findAccount(({ email }) => email === owner);
      if (!reset.ok || account === undefined) {
        return json(400, { code: "INVALID_TOKEN", message: "Invalid token" });
      }
      resetTokens.delete(reset.value.token);
      account.password = reset.value.newPassword;
      account.confirmed = true;
      if (signedInAs === account.email) {
        signedInAs = null;
      }
      return json(200, { status: true });
    },
    "POST /api/auth/send-verification-email": (body) => {
      const sent = decodeJson(EmailBodySchema, body);
      const account = findAccount(({ email }) => sent.ok && email === sent.value.email);
      if (account?.confirmed === false) {
        emails.push({ to: account.email, subject: CONFIRM_SUBJECT });
      }
      return json(200, { status: true });
    },
    "POST /api/trpc/account.setUsername": (body) => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (player === undefined) {
        return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
      }
      const sent = decodeJson(UsernameBodySchema, body);
      const username = UsernameSchema.safeParse(sent.ok ? sent.value.username : undefined);
      if (!username.success) {
        return trpcError(400, "BAD_REQUEST", USERNAME_RULES_MESSAGE);
      }
      const lowercase = username.data.toLowerCase();
      if (
        accounts.some((other) => other !== player && other.username?.toLowerCase() === lowercase)
      ) {
        return trpcError(409, "CONFLICT", USERNAME_TAKEN_MESSAGE);
      }
      player.username = username.data;
      return json(200, { result: { data: { username: username.data } } });
    },
    "POST /api/trpc/account.delete": (body) => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (player === undefined) {
        return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
      }
      const sent = decodeJson(UsernameBodySchema, body);
      if (!sent.ok || sent.value.username !== player.username) {
        return trpcError(400, "BAD_REQUEST", WRONG_USERNAME_MESSAGE);
      }
      accounts.splice(accounts.indexOf(player), 1);
      signedInAs = null;
      return json(200, { result: { data: { deleted: true } } });
    },
    "POST /api/auth/sign-out": () => {
      signedInAs = null;
      return json(200, { success: true });
    },
  };

  const fetchFake = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    requests.push(`${request.method} ${path}`);
    if (down) {
      throw new TypeError("Failed to fetch");
    }
    await waitFor(gate, init?.signal ?? request.signal);
    const refusal = options.refusals?.[`${request.method} ${path}`];
    if (refusal !== undefined) {
      return json(refusal, { code: "REFUSED" });
    }
    const route = routes[`${request.method} ${path}`];
    const body = await request.text();
    outgoing.push({ url: request.url, body });
    return route === undefined ? json(404, { error: "not-found" }) : route(body);
  };

  return {
    clients: {
      auth: createAppAuthClient({ fetch: fetchFake, timeoutMs: options.timeoutMs }),
      trpc: createAppTrpcClient({ fetch: fetchFake, timeoutMs: options.timeoutMs }),
    },
    requests,
    outgoing,
    signedInAs: () => signedInAs,
    emails,
    accounts,
    release: () => release(),
    goDown: () => {
      down = true;
    },
  };
}
