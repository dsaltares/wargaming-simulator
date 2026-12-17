import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Scene } from "three";
import type { ScreenPoint, TablePoint } from "#/logic/camera-input.ts";
import {
  type HandlePose,
  handlePose,
  IDLE_ROTATE,
  type RotateState,
  reduceRotate,
  showsHandle,
  targetStands,
} from "#/logic/rotate.ts";
import { NO_TURN, turnTarget } from "#/logic/selection.ts";
import { groundPose, placeAt } from "./ground-pose.ts";
import { HANDLE_HEIGHT } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import { DRAWN_PARTS } from "./stand-mesh.tsx";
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

type TurnKind = { kind: "idle" } | { kind: "turning" | "wheeling" };

/** A press on a handle: its index in `handleNames`, and the pointer's table point. */
export type HandlePress = { handle: number; point: PlanePoint };

// req: rotate.drag, terrain-turn.handle
/** What a rotate controller turns: the selected unit or stand, or the selected terrain piece. */
export type TurnSubject<S extends TurnKind> = {
  idle: S;
  /** Starts a turn of the current target from a press on a handle; stays idle when there is none. */
  start(game: GameState, press: HandlePress): S;
  move(state: S, point: PlanePoint, shift: boolean, game: GameState): S;
  /** Ends the turn; a release that turned the target gives the command to dispatch. */
  end(state: S, how: "release" | "cancel", game: GameState): { state: S; command?: Command };
  /** Where each handle is drawn for the current target, in `handleNames` order; undefined hides one. */
  handle(state: S, game: GameState): readonly (HandlePose | undefined)[];
  /** Draws the target as `state` turns it, or as the game has it when idle; whether it changed. */
  draw(state: S, game: GameState): boolean;
  /** Draws the target of `turning` back as the game has it: after a cancel or a failed command. */
  restore(turning: S, game: GameState): void;
};

export type RotateControllerOptions<S extends TurnKind> = {
  scene: Scene;
  store: GameStore;
  invalidate: () => void;
  subject: TurnSubject<S>;
  /** The handles' object names in the scene. */
  handleNames: readonly string[];
  picker: {
    handleAt(point: ScreenPoint, name: string): boolean;
    tableAt(point: ScreenPoint): TablePoint | null;
  };
  /** Sets the cursor when a turn starts, and the hover cursor when it ends. */
  grabbing: () => void;
  hover: (point: ScreenPoint | null) => void;
};

export type StandTurnsOptions = {
  scene: Scene;
  store: GameStore;
  selection: SelectionStore;
  /** Whether a stand drag is in progress: the handle is hidden meanwhile. */
  dragging: () => boolean;
  /** False while measure or terrain mode is on: the handle is hidden meanwhile. */
  enabled: () => boolean;
};

// req: rotate.drag, wheel.drag, ground.stands
// The outlines are the stand group's siblings, so they are moved and turned along with it.
export function drawStands(
  scene: Scene,
  terrain: readonly TerrainPiece[],
  stands: readonly Stand[],
) {
  let changed = false;
  for (const stand of stands) {
    for (const { prefix, lift } of DRAWN_PARTS) {
      const object = scene.getObjectByName(`${prefix}${stand.id}`);
      const pose = groundPose(terrain, stand.position, stand.facing, lift);
      changed = (object !== undefined && placeAt(object, pose)) || changed;
    }
  }
  return changed;
}

// req: rotate.handle, rotate.drag, measure.exclusive
/** The selected unit or stand, turned as `rotate.drag` says. */
export function standTurns(options: StandTurnsOptions): TurnSubject<RotateState> {
  const { scene, selection, dragging, enabled } = options;
  const target = (game: GameState) =>
    enabled() ? turnTarget(selection.getSelection(), game) : NO_TURN;
  return {
    idle: IDLE_ROTATE,
    start(game) {
      const turned = target(game);
      return turned.kind === "none"
        ? IDLE_ROTATE
        : reduceRotate(IDLE_ROTATE, { type: "press", target: turned }, game).state;
    },
    move: (state, point, shift, game) =>
      reduceRotate(state, { type: "move", point, shift }, game).state,
    end: (state, how, game) => reduceRotate(state, { type: how }, game),
    handle(state, game) {
      const turned = target(game);
      const pose = showsHandle(turned, dragging()) ? handlePose(state, turned, game) : null;
      return pose === null ? [] : [pose];
    },
    draw: (state, game) =>
      state.kind === "turning" && drawStands(scene, game.terrain, state.stands),
    restore(turning, game) {
      if (turning.kind === "turning") {
        drawStands(scene, game.terrain, targetStands(game, turning.target));
      }
    },
  };
}

// req: rotate.handle, terrain-turn.handle
/** Shows the handles for the turn target, at its drawn facing. */
function placeHandles<S extends TurnKind>(options: RotateControllerOptions<S>, state: S): void {
  const poses = options.subject.handle(state, options.store.getState());
  options.handleNames.forEach((name, index) => {
    const handle = options.scene.getObjectByName(name);
    const pose = poses[index];
    if (handle === undefined) {
      return;
    }
    handle.visible = pose !== undefined;
    if (pose !== undefined) {
      handle.position.set(...toThree(pose.centre, HANDLE_HEIGHT));
      handle.rotation.set(0, facingToRotationY(pose.facing), 0);
    }
  });
}

// req: rotate.drag, rotate.handle, terrain-turn.handle
export function createRotateController<S extends TurnKind>(
  options: RotateControllerOptions<S>,
): RotateController {
  const { store, invalidate, picker, subject } = options;
  let state: S = subject.idle;
  let pointer: ScreenPoint | null = null;
  let shift = false;
  // The walk back from a taken facing can be costly: moves only mark the preview stale, and it
  // runs once per frame (and once more on release, to end where the pointer last was).
  let stale = false;

  const turnTo = () => {
    stale = false;
    const point = pointer === null ? null : picker.tableAt(pointer);
    if (state.kind !== "idle" && point !== null) {
      state = subject.move(state, point, shift, store.getState());
      if (subject.draw(state, store.getState())) {
        invalidate();
      }
    }
  };
  const markStale = () => {
    stale = true;
    invalidate();
  };
  // A cancel, or a command that fails, leaves the target drawn at the preview: draw it back.
  const end = (how: "release" | "cancel") => {
    if (state.kind === "idle") {
      return;
    }
    if (stale) {
      turnTo();
    }
    const turning = state;
    const { state: next, command } = subject.end(turning, how, store.getState());
    state = next;
    if (command === undefined || !store.dispatch(command).ok) {
      subject.restore(turning, store.getState());
    }
    subject.draw(state, store.getState());
    invalidate();
    options.hover(pointer);
  };
  return {
    press(point) {
      const handle = options.handleNames.findIndex((name) => picker.handleAt(point, name));
      const at = handle === -1 ? null : picker.tableAt(point);
      if (at === null) {
        return false;
      }
      pointer = point;
      state =
        state.kind === "idle" ? subject.start(store.getState(), { handle, point: at }) : state;
      if (state.kind === "idle") {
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
      if (state.kind !== "idle" && held !== shift) {
        shift = held;
        markStale();
      }
    },
    release: () => end("release"),
    cancel: () => end("cancel"),
    frame() {
      if (stale) {
        turnTo();
      }
      placeHandles(options, state);
    },
    busy: () => state.kind !== "idle",
  };
}
