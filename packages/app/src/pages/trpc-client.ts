import { createTRPCClient, httpLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@wargaming/server/trpc/router.ts";
import { REQUEST_TIMEOUT_MS } from "./auth-client.ts";

const TRPC_PATH = "/api/trpc";

export type TrpcClientOptions = {
  /** Tests answer with a fake API; the page uses the browser's `fetch`. */
  fetch?: typeof fetch;
  timeoutMs?: number;
};

// req: account.username-choose
export const { TRPCProvider: TrpcProvider, useTRPC: useTrpc } = createTRPCContext<AppRouter>();

/** The server's tRPC API; a request that takes too long fails as if the server couldn't be reached. */
export function createAppTrpcClient({
  fetch = globalThis.fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: TrpcClientOptions = {}) {
  const fetchWithTimeout: typeof globalThis.fetch = (input, init) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetch(input, { ...init, signal });
  };
  return createTRPCClient<AppRouter>({
    links: [httpLink({ url: TRPC_PATH, fetch: fetchWithTimeout })],
  });
}

type ApiOutputs = inferRouterOutputs<AppRouter>;
/** "My games" and "Open games", as the server lists them. */
export type Lobby = ApiOutputs["lobby"]["list"];
/** A game as any signed-in player may see it in the lists. */
export type GameSummary = Lobby["myGames"][number];
/** A game's page, for one of its players or for a visitor. */
export type GameView = NonNullable<ApiOutputs["lobby"]["game"]>;
/** What the server answers to "Join". */
export type JoinResult = ApiOutputs["lobby"]["join"]["result"];

export type AppTrpcClient = ReturnType<typeof createAppTrpcClient>;
