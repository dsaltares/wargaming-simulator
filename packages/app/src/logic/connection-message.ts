import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { resultText } from "./result-text.ts";
import type { Connection } from "./shared-game.ts";

export const CANNOT_CHANGE_MESSAGE = "The table can't be changed now.";
export const RECONNECTING_MESSAGE = "Reconnecting… You can look around, but not change the table.";
export const OUT_OF_DATE_MESSAGE = "This page is out of date. Reload it to go on.";

/** What a shared table says about its connection; `reload` offers the "Reload" button. */
export type ConnectionMessage = { text: string; reload: boolean };

export function finishedMessage(result: GameResult): string {
  return `This game is finished (${resultText(result)}). You can look around, but not change the table.`;
}

// req: online.disconnected
// req: online.hash
// req: result.table
/** While connected, the finished game's line, or nothing. */
export function connectionMessage(
  connection: Connection,
  result: GameResult | null = null,
): ConnectionMessage | null {
  switch (connection) {
    case "connected":
      return result === null ? null : { text: finishedMessage(result), reload: false };
    case "disconnected":
      return { text: RECONNECTING_MESSAGE, reload: false };
    case "out-of-date":
      return { text: OUT_OF_DATE_MESSAGE, reload: true };
  }
}
