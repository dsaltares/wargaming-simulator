import { createContext, type ReactNode, useContext } from "react";
import type { PlayerWithUsername } from "#/logic/page-access.ts";
import { type SessionStatus, sessionStatus } from "#/logic/session-status.ts";
import type { AppAuthClient } from "./auth-client.ts";

const AuthClientContext = createContext<AppAuthClient | null>(null);

export function AuthClientProvider({
  client,
  children,
}: {
  client: AppAuthClient;
  children: ReactNode;
}) {
  return <AuthClientContext value={client}>{children}</AuthClientContext>;
}

export function useAuthClient(): AppAuthClient {
  const client = useContext(AuthClientContext);
  if (client === null) {
    throw new Error("useAuthClient needs an AuthClientProvider above it");
  }
  return client;
}

/** The signed-in player as the session gives them. */
export type SignedInUser = PlayerWithUsername & { email: string };

// req: page.header
// req: page.home
/** Who is signed in. Asks the server, so `/play` never calls it (design §5). */
export function useSessionStatus(): SessionStatus<SignedInUser> {
  const { data, error, isPending } = useAuthClient().useSession();
  return sessionStatus<SignedInUser>({ data, error, isPending });
}

/** The signed-in user's username, or "" without one. */
export function useUsername(): string {
  const status = useSessionStatus();
  return status.kind === "signed-in" ? (status.user.username ?? "") : "";
}
