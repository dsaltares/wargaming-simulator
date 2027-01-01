import type { Command } from "@wargaming/core/commands/command.ts";
import type { Change, ChangeId } from "@wargaming/core/shared/change.ts";
import type { SharedHistory } from "@wargaming/core/shared/shared-history.ts";
import { sharedState } from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { nanoid } from "nanoid";
import type { FollowAnswer, LiveGames } from "#/table/live-games.ts";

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

export type Follower = { history: SharedHistory; steps: Step[]; stop: () => void };

/** Follows the game, collecting its steps, and fails the test if it is refused. */
export async function follower(live: LiveGames, gameId: string, userId: string): Promise<Follower> {
  const steps: Step[] = [];
  const answer: FollowAnswer = await live.follow(gameId, userId, (step) => steps.push(step));
  if (!answer.ok) {
    throw new Error(`${userId} can't follow ${gameId}: ${answer.refusal}`);
  }
  return { history: answer.history, steps, stop: answer.stop };
}

/** The only stand of a new Generic game. */
export function firstStandId(history: SharedHistory): string {
  const stand = sharedState(history).stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand.id;
}
