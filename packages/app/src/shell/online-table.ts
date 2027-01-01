import { useEffect } from "react";
import { toast } from "sonner";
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
/** Each message of a shared table shows as a toast. */
export function useOnlineMessages(online: OnlineTable | undefined): void {
  const onMessage = online?.onMessage;
  useEffect(() => onMessage?.((message) => void toast(message)), [onMessage]);
}
