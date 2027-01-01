import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { Kysely } from "kysely";
import type { Auth } from "#/auth/auth.ts";
import { offersGoogle } from "#/auth/google.ts";
import type { Database } from "#/db/schema.ts";
import type { PasswordGuesses } from "#/lobby/admission.ts";
import type { LiveGames } from "#/table/live-games.ts";
import { appRouter, type LiveTables, type TrpcContext } from "./router.ts";

export const TRPC_BASE_PATH = "/api/trpc";

export type TrpcDependencies = {
  db: Kysely<Database>;
  auth: Auth;
  passwordGuesses: PasswordGuesses;
  liveGames: LiveGames;
};

/** Who is signed in, without renewing the session: tRPC couldn't send the new cookie (design §3). */
export async function sessionUserId(auth: Auth, headers: Headers): Promise<string | null> {
  const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });
  return session?.user.id ?? null;
}

/** `resHeaders` gets the cookies of a sign-out; `live` is null but on a WebSocket. */
export async function contextOf(
  headers: Headers,
  resHeaders: Headers,
  { db, auth, passwordGuesses, liveGames }: TrpcDependencies,
  live: LiveTables | null,
): Promise<TrpcContext> {
  // req: account.delete
  const endSession = async () => {
    const signedOut = await auth.api.signOut({ headers, returnHeaders: true });
    for (const cookie of signedOut.headers.getSetCookie()) {
      resHeaders.append("set-cookie", cookie);
    }
  };
  return {
    db,
    userId: await sessionUserId(auth, headers),
    signInOptions: { google: offersGoogle(auth) },
    endSession,
    hashPassword,
    verifyPassword: (hash, password) => verifyPassword({ hash, password }),
    passwordGuesses,
    liveGames,
    live,
  };
}

const LIVE_ONLY_ROUTER = "table.";

// req: online.access
/**
 * Whether the call names a procedure of the WebSocket only: over HTTP `follow` would start an event stream before
 * its middleware could refuse it.
 */
export function isLiveOnly(request: Request): boolean {
  const paths = new URL(request.url).pathname.slice(TRPC_BASE_PATH.length + 1);
  return decoded(paths)
    .split(",")
    .some((path) => path.startsWith(LIVE_ONLY_ROUTER));
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** tRPC at `/api/trpc/*`, through its fetch adapter. */
export function handleTrpc(request: Request, dependencies: TrpcDependencies): Promise<Response> {
  return fetchRequestHandler({
    endpoint: TRPC_BASE_PATH,
    req: request,
    router: appRouter,
    createContext: ({ resHeaders }) => contextOf(request.headers, resHeaders, dependencies, null),
  });
}
