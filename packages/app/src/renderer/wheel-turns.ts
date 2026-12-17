import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withStandsReplaced } from "@wargaming/core/model/placement.ts";
import type { Scene } from "three";
import {
  IDLE_WHEEL,
  reduceWheel,
  WHEEL_HANDLES,
  type WheelState,
  wheelHandlePoses,
  wheelTarget,
} from "#/logic/wheel.ts";
import { drawStands, type TurnSubject } from "./rotate-controller.ts";
import type { SelectionStore } from "./selection-store.ts";

export type WheelTurnsOptions = {
  scene: Scene;
  selection: SelectionStore;
  /** Whether a stand drag or a turn is in progress: the handles are hidden meanwhile. */
  busy: () => boolean;
  /** False while measure or terrain mode is on: the handles are hidden meanwhile. */
  enabled: () => boolean;
};

// req: wheel.handles, wheel.drag, wheel.release
/** The selected units, wheeled about a front corner by dragging a wheel handle. */
export function wheelTurns({
  scene,
  selection,
  busy,
  enabled,
}: WheelTurnsOptions): TurnSubject<WheelState> {
  const shown = (game: GameState) =>
    enabled() && !busy() ? wheelTarget(selection.getSelection(), game) : [];
  return {
    idle: IDLE_WHEEL,
    start(game, { handle, point }) {
      const unitIds = shown(game);
      const pressed = WHEEL_HANDLES[handle];
      return unitIds.length === 0 || pressed === undefined
        ? IDLE_WHEEL
        : reduceWheel(IDLE_WHEEL, { type: "press", unitIds, handle: pressed, point }, game).state;
    },
    move: (state, point, shift, game) =>
      reduceWheel(state, { type: "move", point, shift }, game).state,
    end: (state, how, game) => reduceWheel(state, { type: how }, game),
    handle(state, game) {
      if (state.kind === "wheeling") {
        return wheelHandlePoses(withStandsReplaced(game, state.stands), state.unitIds);
      }
      return wheelHandlePoses(game, shown(game));
    },
    draw: (state, game) =>
      state.kind === "wheeling" && drawStands(scene, game.terrain, state.stands),
    restore(wheeling, game) {
      if (wheeling.kind === "wheeling") {
        const listed = new Set(wheeling.stands.map(({ id }) => id));
        drawStands(
          scene,
          game.terrain,
          game.stands.filter(({ id }) => listed.has(id)),
        );
      }
    },
  };
}
