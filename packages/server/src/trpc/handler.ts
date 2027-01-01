import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { Kysely } from "kysely";
import type { Auth } from "#/auth/auth.ts";
import type { Database } from "#/db/schema.ts";
import type { PasswordGuesses } from "#/lobby/admission.ts";
import { appRouter, type TrpcContext } from "./router.ts";

export const TRPC_BASE_PATH = "/api/trpc";

export type TrpcDependencies = {
  db: Kysely<Database>;
  auth: Auth;
  passwordGuesses: PasswordGuesses;
};

/** Who is signed in, without renewing the session: tRPC couldn't send the new cookie (design §3). */
async function contextOf(
  request: Request,
  resHeaders: Headers,
  { db, auth, passwordGuesses }: TrpcDependencies,
): Promise<TrpcContext> {
  const session = await auth.api.getSession({
    headers: request.headers,
    query: { disableRefresh: true },
  });
  // req: account.delete
  const endSession = async () => {
    const { headers } = await auth.api.signOut({ headers: request.headers, returnHeaders: true });
    for (const cookie of headers.getSetCookie()) {
      resHeaders.append("set-cookie", cookie);
    }
  };
  return {
    db,
    userId: session?.user.id ?? null,
    endSession,
    hashPassword,
    verifyPassword: (hash, password) => verifyPassword({ hash, password }),
    passwordGuesses,
  };
}

/** tRPC at `/api/trpc/*`, through its fetch adapter. */
export function handleTrpc(request: Request, dependencies: TrpcDependencies): Promise<Response> {
  return fetchRequestHandler({
    endpoint: TRPC_BASE_PATH,
    req: request,
    router: appRouter,
    createContext: ({ resHeaders }) => contextOf(request, resHeaders, dependencies),
  });
}
