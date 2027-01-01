import { useEffect } from "react";
import { toast } from "sonner";
import type { SharedStore } from "./shared-store.ts";

/** What a shared table shows besides the game: for now, the store's messages. */
export type OnlineTable = Pick<SharedStore, "onMessage">;

// req: online.own
// req: online.undo
/** Each message of a shared table shows as a toast. */
export function useOnlineMessages(online: OnlineTable | undefined): void {
  useEffect(() => online?.onMessage((message) => void toast(message)), [online]);
}
