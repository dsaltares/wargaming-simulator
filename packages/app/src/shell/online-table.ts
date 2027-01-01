import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { Connection } from "#/logic/shared-game.ts";
import type { SharedStore } from "./shared-store.ts";

/** What a shared table shows besides the game: the store's messages, the players, and the way to the game's page. */
export type OnlineTable = Pick<
  SharedStore,
  "onMessage" | "subscribe" | "getPresence" | "getConnection"
> & {
  /** The username of whoever is at this table. */
  me: string;
  /** What "Game page" in the "Game" menu does. */
  onGamePage: () => void;
};

// req: online.own
// req: online.undo
// req: online.disconnected
/** Each message of a shared table shows as a toast; one shown already isn't shown twice. */
export function useOnlineMessages(online: OnlineTable | undefined): void {
  const onMessage = online?.onMessage;
  useEffect(() => onMessage?.((message) => void toast(message, { id: message })), [onMessage]);
}

// req: online.disconnected
// req: online.hash
export function useConnection(
  online: Pick<OnlineTable, "getConnection" | "subscribe">,
): Connection {
  return useSyncExternalStore(online.subscribe, online.getConnection);
}
