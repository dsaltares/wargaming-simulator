import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { type Connection, resultMessage } from "#/logic/shared-game.ts";
import type { SharedStore } from "./shared-store.ts";

/** What a shared table shows besides the game: the store's messages, the players, and the way to the game's page. */
export type OnlineTable = Pick<
  SharedStore,
  "onMessage" | "subscribe" | "getPresence" | "getConnection" | "getResult" | "onResult"
> & {
  /** The username of whoever is at this table. */
  me: string;
  /** What "Game page" in the "Game" menu does. */
  onGamePage: () => void;
  /** Opens "Finish game"; absent while the "Game" menu has no "Finish game…". */
  onFinish?: () => void;
  /** Opens "Concede"; absent while the "Game" menu has no "Concede…". */
  onConcede?: () => void;
};

// req: online.own
// req: online.undo
// req: online.disconnected
// req: result.live
/**
 * Each message of a shared table shows as a toast; one shown already isn't shown twice. A message
 * about the result shows each time, the same one again included.
 */
export function useOnlineMessages(online: OnlineTable | undefined): void {
  const onMessage = online?.onMessage;
  useEffect(() => onMessage?.((message) => void toast(message, { id: message })), [onMessage]);
  const onResult = online?.onResult;
  const me = online?.me ?? "";
  useEffect(
    () =>
      onResult?.(({ result, by }) => {
        const message = resultMessage(result, by, me);
        if (message !== undefined) {
          toast(message);
        }
      }),
    [onResult, me],
  );
}

// req: result.table
export function useResult(online: Pick<OnlineTable, "getResult" | "subscribe">): GameResult | null {
  return useSyncExternalStore(online.subscribe, online.getResult);
}

// req: online.disconnected
// req: online.hash
export function useConnection(
  online: Pick<OnlineTable, "getConnection" | "subscribe">,
): Connection {
  return useSyncExternalStore(online.subscribe, online.getConnection);
}
