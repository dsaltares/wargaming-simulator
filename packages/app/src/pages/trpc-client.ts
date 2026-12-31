import { createTRPCClient, httpLink } from "@trpc/client";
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

export type AppTrpcClient = ReturnType<typeof createAppTrpcClient>;
