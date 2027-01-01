import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withStandsReplaced } from "@wargaming/core/model/placement.ts";
import type { Scene } from "three";
import { NOTHING_HELD } from "#/logic/changed-entities.ts";
import type { HandlePose } from "#/logic/rotate.ts";
import {
  IDLE_WHEEL,
  reduceWheel,
  WHEEL_HANDLES,
  type WheelState,
  wheelHandlePoses,
  wheelTarget,
} from "#/logic/wheel.ts";
import { wheelFeedback } from "#/logic/wheel-feedback.ts";
import type { DragStore } from "./drag-store.ts";
import { drawStands } from "./draw-stands.ts";
import type { TurnSubject } from "./rotate-controller.ts";
import type { SelectionStore } from "./selection-store.ts";
import type { UnitsStore } from "./units-store.ts";

export type WheelTurnsOptions = {
  scene: Scene;
  selection: SelectionStore;
  /** Where the wheel's ghosts, arc and label are published. */
  dragStore: DragStore;
  /** The chosen units: a Shift wheel snaps to whole ones, read on every move. */
  units: UnitsStore;
  /** Whether a stand drag or a turn is in progress: the handles are hidden meanwhile. */
  busy: () => boolean;
  /** False while measure or terrain mode is on: the handles are hidden meanwhile. */
  enabled: () => boolean;
};

// req: wheel.handles, wheel.swing, wheel.snap, wheel.release, wheel.feedback
/** The selected units, wheeled about a front corner by dragging a wheel handle. */
export function wheelTurns({
  scene,
  selection,
  dragStore,
  units,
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
      reduceWheel(state, { type: "move", point, shift, units: units.getState().units }, game).state,
    end: (state, how, game) => reduceWheel(state, { type: how }, game),
    handle(state, game) {
      if (state.kind === "wheeling") {
        return draggedHandle(state, game);
      }
      return wheelHandlePoses(game, shown(game));
    },
    draw(state, game) {
      dragStore.setWheel(wheelFeedback(state, game));
      return state.kind === "wheeling" && drawStands(scene, game, state.stands);
    },
    restore(wheeling, game) {
      if (wheeling.kind === "wheeling") {
        const listed = new Set(wheeling.stands.map(({ id }) => id));
        drawStands(
          scene,
          game,
          game.stands.filter(({ id }) => listed.has(id)),
        );
      }
    },
    // req: online.interrupt
    held: (state) =>
      state.kind === "wheeling" ? { stands: state.stands.map(({ id }) => id) } : NOTHING_HELD,
  };
}

// req: wheel.feedback
/** Only the dragged handle, where the wheel leaves it: the rear-left one turns about the right. */
function draggedHandle(
  state: Extract<WheelState, { kind: "wheeling" }>,
  game: GameState,
): readonly (HandlePose | undefined)[] {
  const poses = wheelHandlePoses(withStandsReplaced(game, state.stands), state.unitIds);
  const dragged = state.pivot === "right" ? 0 : 1;
  return poses.map((pose, index) => (index === dragged ? pose : undefined));
}
