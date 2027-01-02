import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { Change, ChangeId } from "@wargaming/core/shared/change.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import type { SharedHistory } from "@wargaming/core/shared/shared-history.ts";
import { sharedState } from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { nanoid } from "nanoid";
import type { CloseReason, FollowAnswer, Follower, LiveGames } from "#/table/live-games.ts";
import type { PlayerPresence } from "#/table/presence.ts";

export function commandChange(command: Command, id: ChangeId = nanoid()): Change {
  return { id, type: "command", command };
}

export function moveStand(standId: string, x: number, id?: ChangeId): Change {
  return commandChange({ type: "stand.move", args: { standId, to: { x, y: 0 } } }, id);
}

export function undo(target: ChangeId): Change {
  return { id: nanoid(), type: "undo", target };
}

export function redo(target: ChangeId): Change {
  return { id: nanoid(), type: "redo", target };
}

export type CollectedPreview = { from: string; by: string; preview: Preview | null };

export type Collecting = Follower & {
  steps: Step[];
  previews: CollectedPreview[];
  players: PlayerPresence[][];
  results: { result: GameResult | null; by: string | null }[];
  closed: CloseReason[];
  /** Whether `isSignedIn` answers yes; tests set it to end the session. */
  signedIn: boolean;
};

/** A follower for `userId` over `connection` (a new one by default) that collects what it is told. */
export function collecting(userId: string, connection: object = {}): Collecting {
  const collected: Collecting = {
    userId,
    connection,
    id: nanoid(),
    signedIn: true,
    isSignedIn: async () => collected.signedIn,
    steps: [],
    previews: [],
    players: [],
    results: [],
    closed: [],
    onStep: (step) => collected.steps.push(step),
    onPlayers: (players) => collected.players.push(players),
    onResult: (result, by) => collected.results.push({ result, by }),
    onPreview: (from, by, preview) => collected.previews.push({ from, by, preview }),
    onClose: (reason) => collected.closed.push(reason),
  };
  return collected;
}

export type Following = Collecting & { history: SharedHistory; stop: () => void };

/** Follows the game, collecting what it is told, and fails the test if it is refused. */
export async function follower(
  live: LiveGames,
  gameId: string,
  userId: string,
  connection?: object,
): Promise<Following> {
  const collected = collecting(userId, connection);
  const answer: FollowAnswer = await live.follow(gameId, collected);
  if (!answer.ok) {
    throw new Error(`${userId} can't follow ${gameId}: ${answer.refusal}`);
  }
  return Object.assign(collected, { history: answer.history, stop: answer.stop });
}

/** The only stand of a new Generic game. */
export function firstStandId(history: SharedHistory): string {
  const stand = sharedState(history).stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand.id;
}
