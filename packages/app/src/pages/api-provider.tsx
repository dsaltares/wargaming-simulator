import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { OpenTable } from "#/logic/table-access.ts";
import type { AppAuthClient } from "./auth-client.ts";
import { AuthClientProvider } from "./auth-context.tsx";
import { type OpenAddress, OpenAddressContext } from "./open-address-context.tsx";
import { OpenTableContext } from "./open-table-context.tsx";
import { type AppTrpcClient, TrpcProvider } from "./trpc-client.ts";

/**
 * `openTable`: how shared tables connect; a WebSocket made by their page when omitted. `openAddress`: how the page
 * leaves for another site; the browser goes there when omitted.
 */
export type ApiClients = {
  auth: AppAuthClient;
  trpc: AppTrpcClient;
  openTable?: OpenTable;
  openAddress?: OpenAddress;
};

// req: account.username-choose
/** The server's APIs for every page: Better Auth's client, and tRPC through TanStack Query (design §5). */
export function ApiProvider({ clients, children }: { clients: ApiClients; children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <AuthClientProvider client={clients.auth}>
      <QueryClientProvider client={queryClient}>
        <TrpcProvider trpcClient={clients.trpc} queryClient={queryClient}>
          <OpenTableContext value={clients.openTable}>
            {clients.openAddress === undefined ? (
              children
            ) : (
              <OpenAddressContext value={clients.openAddress}>{children}</OpenAddressContext>
            )}
          </OpenTableContext>
        </TrpcProvider>
      </QueryClientProvider>
    </AuthClientProvider>
  );
}
