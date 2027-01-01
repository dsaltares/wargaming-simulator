import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { type Player, playersOf } from "#/model/players.ts";
import type { Change, ChangeId } from "#/shared/change.ts";
import { type ChangeResult, type SharedHistory, sharedState } from "#/shared/shared-history.ts";
import { hashPlayers } from "#/shared/state-hash.ts";
import { standAt, tableWith } from "./fixtures.ts";

const SQUARE_40: Base = { shape: "rect", width: 40, depth: 40 };

export const STAND_A = "A".padEnd(21, "a");
export const STAND_B = "B".padEnd(21, "b");
export const STAND_C = "C".padEnd(21, "c");

/** A 6 × 4 ft table with 40 mm stands `A`, `B` and `C` at (0, 0), (200, 0) and (400, 0). */
export function threeStands(): GameState {
  return tableWith(
    standAt(STAND_A, SQUARE_40, 0),
    standAt(STAND_B, SQUARE_40, 200),
    standAt(STAND_C, SQUARE_40, 400),
  );
}

/** A change ID made of a prefix and a number, padded to 21 characters. */
export function changeId(prefix: string, index: number): ChangeId {
  return `${prefix}${String(index).padStart(21 - prefix.length, "0")}`;
}

export function moveCommand(standId: EntityId, x: number, y = 0): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

export function commandChange(id: ChangeId, command: Command): Change {
  return { id, type: "command", command };
}

export function moveChange(id: ChangeId, standId: EntityId, x: number, y = 0): Change {
  return commandChange(id, moveCommand(standId, x, y));
}

export function undoChange(id: ChangeId, target: ChangeId): Change {
  return { id, type: "undo", target };
}

export function redoChange(id: ChangeId, target: ChangeId): Change {
  return { id, type: "redo", target };
}

/** A `players.set` that replaces the players shown in `shown`. */
export function playersChange(id: ChangeId, shown: GameState, players: Player[]): Change {
  return {
    id,
    type: "command",
    command: { type: "players.set", args: { players } },
    replaces: hashPlayers(playersOf(shown)),
  };
}

/** The undo a player would send: it names the command before the current step. */
export function undoOf(history: SharedHistory, id: ChangeId): Change | undefined {
  const target = history.entries[history.step - 1]?.id;
  return target === undefined ? undefined : undoChange(id, target);
}

/** The redo a player would send: it names the command after the current step. */
export function redoOf(history: SharedHistory, id: ChangeId): Change | undefined {
  const target = history.entries[history.step]?.id;
  return target === undefined ? undefined : redoChange(id, target);
}

/** The history an accepted change produced; fails the test on a refusal. */
export function okHistory(result: ChangeResult): SharedHistory {
  if (!result.ok) {
    throw new Error(`expected the change to be accepted, got ${result.refusal}`);
  }
  return result.history;
}

export function positionOf(history: SharedHistory, standId: EntityId) {
  return sharedState(history).stands.find(({ id }) => id === standId)?.position;
}
