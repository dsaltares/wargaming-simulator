import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

export type Cookie = {
  name: string;
  value: string;
  /** The cookie's attributes, lowercased, as `Set-Cookie` gave them. */
  attributes: Map<string, string>;
  expiresAt: number | undefined;
};

const SessionSchema = z
  .object({
    user: z.object({
      id: z.string(),
      email: z.string(),
      emailVerified: z.boolean(),
      username: z.string().nullable(),
    }),
  })
  .nullable();
const BodySchema = z.record(z.string(), z.unknown());

export type SessionUser = NonNullable<z.output<typeof SessionSchema>>["user"];

/**
 * A browser for tests: it keeps the cookies the server sets, sends them back, and sends its page's
 * `Origin` with every request that isn't a GET, as a browser does. Redirects are not followed.
 */
export class Browser {
  readonly cookies = new Map<string, Cookie>();
  readonly #serverUrl: string;
  readonly #origin: string;
  readonly #headers: Record<string, string>;

  /**
   * `origin` is the page's address, the server's public one; requests go to `serverUrl`. `headers`
   * go with every request, as a proxy in front of the server adds them.
   */
  constructor(serverUrl: string, origin: string = serverUrl, headers: Record<string, string> = {}) {
    this.#serverUrl = serverUrl;
    this.#origin = origin;
    this.#headers = headers;
  }

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    for (const [name, value] of Object.entries(this.#headers)) {
      headers.set(name, value);
    }
    const cookie = this.cookieHeader();
    if (cookie !== "") {
      headers.set("cookie", cookie);
    }
    if ((init.method ?? "GET") !== "GET") {
      headers.set("origin", this.#origin);
    }
    const response = await fetch(new URL(path, this.#serverUrl), {
      ...init,
      headers,
      redirect: "manual",
    });
    this.#store(response.headers.getSetCookie());
    return response;
  }

  post(path: string, body: z.input<typeof BodySchema>): Promise<Response> {
    return this.fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: encodeJson(BodySchema, body),
    });
  }

  /** Opens a link from an email: its path and query, on this browser's server. */
  open(link: string): Promise<Response> {
    const url = new URL(link);
    return this.fetch(`${url.pathname}${url.search}`);
  }

  signUp(email: string, password: string, extra: Record<string, unknown> = {}): Promise<Response> {
    return this.post("/api/auth/sign-up/email", { name: "", email, password, ...extra });
  }

  signIn(email: string, password: string): Promise<Response> {
    return this.post("/api/auth/sign-in/email", { email, password });
  }

  /** "Send it again" on "Check your email". */
  sendConfirmationAgain(email: string): Promise<Response> {
    return this.post("/api/auth/send-verification-email", { email });
  }

  requestPasswordReset(email: string): Promise<Response> {
    return this.post("/api/auth/request-password-reset", { email });
  }

  resetPassword(token: string, newPassword: string): Promise<Response> {
    return this.post("/api/auth/reset-password", { token, newPassword });
  }

  /** `account.setUsername` through tRPC, as the `/username` page sends it. */
  setUsername(username: string): Promise<Response> {
    return this.post("/api/trpc/account.setUsername", { username });
  }

  /** `account.delete` through tRPC, as the dialog on `/account` sends it. */
  deleteAccount(username: string): Promise<Response> {
    return this.post("/api/trpc/account.delete", { username });
  }

  /** `account.signInMethods` through tRPC, as `/account` asks for it. */
  signInMethods(): Promise<Response> {
    return this.fetch("/api/trpc/account.signInMethods");
  }

  /** `account.disconnectGoogle` through tRPC, as "Disconnect Google" sends it. */
  disconnectGoogle(): Promise<Response> {
    return this.post("/api/trpc/account.disconnectGoogle", {});
  }

  /** `lobby.create` through tRPC, as "Create game" sends it. */
  createGame(input: z.input<typeof BodySchema>): Promise<Response> {
    return this.post("/api/trpc/lobby.create", input);
  }

  /** `lobby.list` through tRPC, as `/games` asks for it. */
  listGames(): Promise<Response> {
    return this.fetch("/api/trpc/lobby.list");
  }

  /** `lobby.past` through tRPC, as `/games/past` asks for it; `cursor` is sent as given. */
  pastGames(cursor?: unknown): Promise<Response> {
    const input = encodeJson(BodySchema, cursor === undefined ? {} : { cursor });
    return this.fetch(`/api/trpc/lobby.past?input=${encodeURIComponent(input)}`);
  }

  /** `lobby.game` through tRPC, as a game's page asks for it. */
  showGame(id: string, invite?: string): Promise<Response> {
    const input = encodeJson(BodySchema, invite === undefined ? { id } : { id, invite });
    return this.fetch(`/api/trpc/lobby.game?input=${encodeURIComponent(input)}`);
  }

  /** `lobby.join` through tRPC, as "Join" sends it. */
  joinGame(input: z.input<typeof BodySchema>): Promise<Response> {
    return this.post("/api/trpc/lobby.join", input);
  }

  /** `lobby.finish` through tRPC, as "Finish" and "Concede" send it. */
  finishGame(input: z.input<typeof BodySchema>): Promise<Response> {
    return this.post("/api/trpc/lobby.finish", input);
  }

  /** `lobby.reopen` through tRPC, as "Reopen" sends it once confirmed. */
  reopenGame(id: string): Promise<Response> {
    return this.post("/api/trpc/lobby.reopen", { id });
  }

  /** `lobby.leave` through tRPC, as "Leave" sends it once confirmed. */
  leaveGame(id: string): Promise<Response> {
    return this.post("/api/trpc/lobby.leave", { id });
  }

  signOut(): Promise<Response> {
    return this.post("/api/auth/sign-out", {});
  }

  /** Who is signed in, as a page reading the session sees it; `null` when signed out. */
  async user(): Promise<SessionUser | null> {
    const response = await this.fetch("/api/auth/get-session");
    const session = decodeJson(SessionSchema, await response.text());
    if (!session.ok) {
      throw new Error(`Unexpected session: ${session.error.message}`);
    }
    return session.value?.user ?? null;
  }

  /** The `Cookie` header this browser sends now. */
  cookieHeader(): string {
    const now = Date.now();
    return [...this.cookies.values()]
      .filter((cookie) => cookie.expiresAt === undefined || cookie.expiresAt > now)
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
  }

  #store(setCookies: string[]): void {
    for (const setCookie of setCookies) {
      const cookie = parseSetCookie(setCookie);
      if (cookie.expiresAt !== undefined && cookie.expiresAt <= Date.now()) {
        this.cookies.delete(cookie.name);
      } else {
        this.cookies.set(cookie.name, cookie);
      }
    }
  }
}

export function parseSetCookie(setCookie: string): Cookie {
  const [pair = "", ...parts] = setCookie.split(";").map((part) => part.trim());
  const equals = pair.indexOf("=");
  const attributes = new Map(
    parts.map((part) => {
      const [key = "", ...value] = part.split("=");
      return [key.toLowerCase(), value.join("=")] as const;
    }),
  );
  return {
    name: pair.slice(0, equals),
    value: pair.slice(equals + 1),
    attributes,
    expiresAt: expiry(attributes),
  };
}

function expiry(attributes: Map<string, string>): number | undefined {
  const maxAge = attributes.get("max-age");
  if (maxAge !== undefined) {
    return Date.now() + Number(maxAge) * 1000;
  }
  const expires = attributes.get("expires");
  return expires === undefined ? undefined : Date.parse(expires);
}
