import type { GameState } from "@wargaming/core/model/game-state.ts";
import { IDLE_WHEEL, type WheelState, wheelHandlePoses, wheelTarget } from "#/logic/wheel.ts";
import type { TurnSubject } from "./rotate-controller.ts";
import type { SelectionStore } from "./selection-store.ts";

export type WheelTurnsOptions = {
  selection: SelectionStore;
  /** Whether a stand drag or a turn is in progress: the handles are hidden meanwhile. */
  busy: () => boolean;
  /** False while measure or terrain mode is on: the handles are hidden meanwhile. */
  enabled: () => boolean;
};

// req: wheel.handles
/** The selected units, wheeled about a front corner: for now only their handles are drawn. */
export function wheelTurns({
  selection,
  busy,
  enabled,
}: WheelTurnsOptions): TurnSubject<WheelState> {
  const shown = (game: GameState) =>
    enabled() && !busy() ? wheelTarget(selection.getSelection(), game) : [];
  return {
    idle: IDLE_WHEEL,
    start: () => IDLE_WHEEL,
    move: (state) => state,
    end: (state) => ({ state }),
    handle: (_state, game) => wheelHandlePoses(game, shown(game)),
    draw: () => false,
    restore: () => undefined,
  };
}
