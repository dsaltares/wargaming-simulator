import { useEffect } from "react";
import { LOBBY_REFRESH_MS, SERVER_RETRYING_MESSAGE } from "#/logic/lobby-refresh.ts";
import { useAuthClient } from "./auth-context.tsx";
import { isUnauthorized } from "./use-request.ts";

// req: lobby.refresh
/** The games pages' queries: the interval is the retry, and an offline browser fails like the rest. */
export const LOBBY_QUERY_OPTIONS = {
  refetchInterval: LOBBY_REFRESH_MS,
  retry: false,
  networkMode: "always",
} as const;

// req: lobby.refresh
// req: lobby.access
/** Says the server can't be reached while a lobby query fails; a lost session sends the player to sign in. */
export function LobbyQueryStatus({ error }: { error: unknown }) {
  const { refetch } = useAuthClient().useSession();
  const unauthorized = isUnauthorized(error);
  useEffect(() => {
    if (unauthorized) {
      void refetch();
    }
  }, [unauthorized, refetch]);
  if (error === null || error === undefined || unauthorized) {
    return null;
  }
  return (
    <p role="alert" className="text-muted-foreground text-sm">
      {SERVER_RETRYING_MESSAGE}
    </p>
  );
}
