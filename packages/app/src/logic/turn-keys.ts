import type { StandRotate } from "@wargaming/core/commands/stand-rotate.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

const FULL_TURN = 3600;
const STEP = 150;
const FINE_STEP = 10;

// req: rotate.keys
/** Clockwise sign of the turn for a physical key position (`KeyboardEvent.code`). */
const TURN_DIRECTIONS: ReadonlyMap<string, number> = new Map([
  ["KeyQ", -1],
  ["KeyE", 1],
]);

export type TurnKey = { code: string; shift: boolean };

// req: rotate.keys
/** The `stand.rotate` a Q or E press applies when the selection covers one stand, or null. */
export function turnForKey(
  key: TurnKey,
  selectedStands: readonly EntityId[],
  state: GameState,
): StandRotate | null {
  const direction = TURN_DIRECTIONS.get(key.code);
  const [standId] = selectedStands;
  if (direction === undefined || selectedStands.length !== 1) {
    return null;
  }
  const stand = state.stands.find(({ id }) => id === standId);
  if (stand === undefined) {
    return null;
  }
  const step = direction * (key.shift ? FINE_STEP : STEP);
  const facing = (stand.facing + step + FULL_TURN) % FULL_TURN;
  return { type: "stand.rotate", args: { standId: stand.id, facing } };
}
