import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Scene } from "three";
import type { ScreenPoint, TablePoint } from "#/logic/camera-input.ts";
import {
  drawnFacing,
  handleCentre,
  IDLE_ROTATE,
  type RotateEvent,
  type RotateState,
  reduceRotate,
  showsHandle,
} from "#/logic/rotate.ts";
import { selectedStandIds } from "#/logic/selection.ts";
import { HANDLE_HEIGHT, ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import { HIGHLIGHT_PREFIX, STAND_PREFIX } from "./stand-mesh.tsx";
import { facingToRotationY, toThree } from "./three-mapping.ts";

export type RotateController = {
  /** Starts a turn when the press is on the handle; returns whether it did. */
  press(point: ScreenPoint): boolean;
  move(point: ScreenPoint | null, shift: boolean): void;
  /** Shift was pressed or released: the snap changes even if the pointer stays still. */
  shift(held: boolean): void;
  release(): void;
  cancel(): void;
  /** Once per frame: turns the stand toward the pointer, then places the handle. */
  frame(): void;
  busy(): boolean;
};

export type RotateControllerOptions = {
  scene: Scene;
  store: GameStore;
  selection: SelectionStore;
  invalidate: () => void;
  picker: {
    handleAt(point: ScreenPoint): boolean;
    tableAt(point: ScreenPoint): TablePoint | null;
  };
  /** Whether a stand drag is in progress: the handle is hidden meanwhile. */
  dragging: () => boolean;
  /** False while measure mode is on: the handle is hidden meanwhile. */
  enabled: () => boolean;
  /** Sets the cursor when a turn starts, and the hover cursor when it ends. */
  grabbing: () => void;
  hover: (point: ScreenPoint | null) => void;
};

// req: rotate.drag
// The highlight is the stand group's sibling, so it is turned along with it.
function drawFacing(scene: Scene, standId: EntityId, facing: number): boolean {
  const rotationY = facingToRotationY(facing);
  let changed = false;
  for (const prefix of [STAND_PREFIX, HIGHLIGHT_PREFIX]) {
    const rotation = scene.getObjectByName(`${prefix}${standId}`)?.rotation;
    if (rotation !== undefined && rotation.y !== rotationY) {
      rotation.set(0, rotationY, 0);
      changed = true;
    }
  }
  return changed;
}

// req: rotate.handle, measure.exclusive
/** Shows the handle for a single selected stand, in front of its drawn facing. */
function placeHandle(options: RotateControllerOptions, state: RotateState): void {
  const { scene, store, selection, dragging, enabled } = options;
  const handle = scene.getObjectByName(ROTATE_HANDLE_NAME);
  if (handle === undefined) {
    return;
  }
  const ids = selectedStandIds(selection.getSelection(), store.getState());
  const stand =
    enabled() && showsHandle(ids, dragging())
      ? store.getState().stands.find(({ id }) => id === ids[0])
      : undefined;
  handle.visible = stand !== undefined;
  if (stand !== undefined) {
    const facing = drawnFacing(state, stand);
    handle.position.set(...toThree(handleCentre(stand, facing), HANDLE_HEIGHT));
    handle.rotation.set(0, facingToRotationY(facing), 0);
  }
}

// req: rotate.drag, rotate.handle
export function createRotateController(options: RotateControllerOptions): RotateController {
  const { scene, store, invalidate, picker } = options;
  let state: RotateState = IDLE_ROTATE;
  let pointer: ScreenPoint | null = null;
  let shift = false;
  // The walk back from a taken facing can be costly: moves only mark the preview stale, and it
  // runs once per frame (and once more on release, to end where the pointer last was).
  let stale = false;

  const turnTo = () => {
    stale = false;
    const point = pointer === null ? null : picker.tableAt(pointer);
    if (state.kind === "turning" && point !== null) {
      state = reduceRotate(state, { type: "move", point, shift }, store.getState()).state;
      if (state.kind === "turning" && drawFacing(scene, state.standId, state.preview)) {
        invalidate();
      }
    }
  };
  const markStale = () => {
    stale = true;
    invalidate();
  };
  // A cancel, or a command that fails, leaves the stand drawn at the preview: turn it back.
  const end = (event: RotateEvent) => {
    if (state.kind !== "turning") {
      return;
    }
    if (stale) {
      turnTo();
    }
    const { standId, start } = state;
    const { state: next, command } = reduceRotate(state, event, store.getState());
    state = next;
    if (command === undefined || !store.dispatch(command).ok) {
      drawFacing(scene, standId, start);
    }
    invalidate();
    options.hover(pointer);
  };
  return {
    press(point) {
      const selected = selectedStandIds(options.selection.getSelection(), store.getState());
      const [standId] = selected;
      if (standId === undefined || selected.length !== 1 || !picker.handleAt(point)) {
        return false;
      }
      pointer = point;
      state = reduceRotate(state, { type: "press", standId }, store.getState()).state;
      if (state.kind !== "turning") {
        return false;
      }
      options.grabbing();
      return true;
    },
    move(point, held) {
      pointer = point;
      shift = held;
      markStale();
    },
    shift(held) {
      if (state.kind === "turning" && held !== shift) {
        shift = held;
        markStale();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame() {
      if (stale) {
        turnTo();
      }
      placeHandle(options, state);
    },
    busy: () => state.kind === "turning",
  };
}
