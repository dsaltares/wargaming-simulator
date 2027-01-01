import type { Connection } from "./shared-game.ts";

export const CANNOT_CHANGE_MESSAGE = "The table can't be changed now.";
export const RECONNECTING_MESSAGE = "Reconnecting… You can look around, but not change the table.";
export const OUT_OF_DATE_MESSAGE = "This page is out of date. Reload it to go on.";

/** What a shared table says about its connection; `reload` offers the "Reload" button. */
export type ConnectionMessage = { text: string; reload: boolean };

// req: online.disconnected
// req: online.hash
/** Nothing while connected. */
export function connectionMessage(connection: Connection): ConnectionMessage | null {
  switch (connection) {
    case "connected":
      return null;
    case "disconnected":
      return { text: RECONNECTING_MESSAGE, reload: false };
    case "out-of-date":
      return { text: OUT_OF_DATE_MESSAGE, reload: true };
  }
}
