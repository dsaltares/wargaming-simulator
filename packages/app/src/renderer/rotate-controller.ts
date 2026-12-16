import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Scene } from "three";
import type { ScreenPoint, TablePoint } from "#/logic/camera-input.ts";
import {
  handlePose,
  IDLE_ROTATE,
  type RotateEvent,
  type RotateState,
  reduceRotate,
  showsHandle,
  targetStands,
} from "#/logic/rotate.ts";
import { NO_TURN, turnTarget } from "#/logic/selection.ts";
import { HANDLE_HEIGHT, ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import { DRAWN_PREFIXES } from "./stand-mesh.tsx";
import { facingToRotationY, toThree } from "./three-mapping.ts";

export type RotateController = {
  /** Starts a turn when the press is on the handle; returns whether it did. */
  press(point: ScreenPoint): boolean;
  move(point: ScreenPoint | null, shift: boolean): void;
  /** Shift was pressed or released: the snap changes even if the pointer stays still. */
  shift(held: boolean): void;
  release(): void;
  cancel(): void;
  /** Once per frame: turns the target toward the pointer, then places the handle. */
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
// The outlines are the stand group's siblings, so they are moved and turned along with it.
function drawStands(scene: Scene, stands: readonly Stand[]): boolean {
  let changed = false;
  for (const stand of stands) {
    const [x, , z] = toThree(stand.position);
    const rotationY = facingToRotationY(stand.facing);
    for (const prefix of DRAWN_PREFIXES) {
      const object = scene.getObjectByName(`${prefix}${stand.id}`);
      const { position, rotation } = object ?? {};
      if (position === undefined || rotation === undefined) {
        continue;
      }
      if (position.x !== x || position.z !== z || rotation.y !== rotationY) {
        position.set(x, position.y, z);
        rotation.set(0, rotationY, 0);
        changed = true;
      }
    }
  }
  return changed;
}

// req: rotate.handle, measure.exclusive
/** Shows the handle for the turn target, ahead of its drawn facing. */
function placeHandle(options: RotateControllerOptions, state: RotateState): void {
  const { scene, store, selection, dragging, enabled } = options;
  const handle = scene.getObjectByName(ROTATE_HANDLE_NAME);
  if (handle === undefined) {
    return;
  }
  const game = store.getState();
  const target = enabled() ? turnTarget(selection.getSelection(), game) : NO_TURN;
  const pose = showsHandle(target, dragging()) ? handlePose(state, target, game) : null;
  handle.visible = pose !== null;
  if (pose !== null) {
    handle.position.set(...toThree(pose.centre, HANDLE_HEIGHT));
    handle.rotation.set(0, facingToRotationY(pose.facing), 0);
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
      if (state.kind === "turning" && drawStands(scene, state.stands)) {
        invalidate();
      }
    }
  };
  const markStale = () => {
    stale = true;
    invalidate();
  };
  // A cancel, or a command that fails, leaves the stands drawn at the preview: draw them back.
  const end = (event: RotateEvent) => {
    if (state.kind !== "turning") {
      return;
    }
    if (stale) {
      turnTo();
    }
    const { target } = state;
    const { state: next, command } = reduceRotate(state, event, store.getState());
    state = next;
    if (command === undefined || !store.dispatch(command).ok) {
      drawStands(scene, targetStands(store.getState(), target));
    }
    invalidate();
    options.hover(pointer);
  };
  return {
    press(point) {
      const target = turnTarget(options.selection.getSelection(), store.getState());
      if (target.kind === "none" || !picker.handleAt(point)) {
        return false;
      }
      pointer = point;
      state = reduceRotate(state, { type: "press", target }, store.getState()).state;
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
