import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { ChangeRequest } from "@wargaming/core/shared/change-request.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import type { Refusal } from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import type { Answer, WholeGame } from "./shared-game.ts";

export type TablePlayer = { username: string; connected: boolean };

/**
 * What following a table receives; `missed` marks a step it catches up on, `by` who changed the result or drags, and
 * `from` whose drag a preview is.
 */
export type TableEvent =
  | ({ type: "game" } & WholeGame)
  | { type: "step"; step: Step; missed: boolean }
  | { type: "players"; players: readonly TablePlayer[] }
  | { type: "result"; result: GameResult | null; by: string | null }
  | { type: "preview"; from: string; by: string; preview: Preview | null };

/**
 * The server's answer to one change: `no-access`, `invalid` and `finished` are its own refusals;
 * `command` is what it drew for a roll or reroll.
 */
export type SendAnswer =
  | { type: "accepted"; seq: number; command?: Command }
  | { type: "refused"; refusal: Refusal | ServersOwn };

export type FollowListener = {
  /** The server took the follow: the table is connected. */
  started: () => void;
  event: (event: TableEvent) => void;
  /** The follow ended, with its connection or by the server. */
  ended: () => void;
};

/** A table's way to the server: one follow at a time, and the changes it sends. */
export type TableConnection = {
  /** Follows the game after step `lastSeq`, or from the whole game without it, until the returned stop. */
  follow: (lastSeq: number | undefined, listener: FollowListener) => () => void;
  /** Rejects when it fails, which says nothing about whether the changes were applied. */
  send: (changes: readonly ChangeRequest[]) => Promise<readonly SendAnswer[]>;
  close: () => void;
};

const RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000];

// req: online.reconnect
/** How long to wait before the attempt after `failed` ones in a row. */
export function retryDelay(failed: number): number {
  return RETRY_DELAYS_MS[Math.min(failed, RETRY_DELAYS_MS.length - 1)] ?? 0;
}

// req: online.own
// req: result.table
// req: online.roll-wait
/** A refusal of the server's own takes the change back like one that no longer fits. */
export function answerOf(sent: SendAnswer): Answer {
  if (sent.type === "accepted") {
    const { seq, command } = sent;
    return command === undefined ? { accepted: true, seq } : { accepted: true, seq, command };
  }
  const { refusal } = sent;
  return {
    accepted: false,
    refusal: isServersOwn(refusal) ? "not-current" : refusal,
  };
}

type ServersOwn = "no-access" | "invalid" | "finished";

function isServersOwn(refusal: Refusal | ServersOwn): refusal is ServersOwn {
  return refusal === "no-access" || refusal === "invalid" || refusal === "finished";
}
