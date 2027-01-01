import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import { type Held, NOTHING_HELD } from "#/logic/changed-entities.ts";
import {
  type DragEvent,
  type DragResult,
  type DragState,
  drawnStand,
  IDLE_DRAG,
  reduceDrag,
} from "#/logic/drag.ts";
import type { AppliedStore } from "./applied-store.ts";
import { showCursor } from "./canvas-cursor.ts";
import type { DragStore } from "./drag-store.ts";
import { drawStands } from "./draw-stands.ts";
import type { HoverStore } from "./hover-store.ts";
import type { Picker } from "./picker.ts";
import { ROTATE_HANDLE_NAME, WHEEL_HANDLE_NAMES } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import type { SnapStore } from "./snap-store.ts";
import type { UnitsStore } from "./units-store.ts";

export type DragInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  /** Read at each press: no drag or turn starts while the game can't be changed. */
  store: AppliedStore;
  selection: SelectionStore;
  hover: HoverStore;
  /** Where the drag state is published for the move feedback. */
  dragStore: DragStore;
  /** The chosen units, which a Shift wheel snaps to. */
  units: UnitsStore;
  /** Whether the "Snap" toggle is on: read at each move. */
  snap: SnapStore;
  invalidate: () => void;
  /** False while measure mode is on: left presses, the hover cursor and the handle are paused. */
  enabled: () => boolean;
  /** The `selection-box` element, or null before it mounts. */
  selectionBox: () => HTMLElement | null;
  /** Whether Space is held: a left press then pans the view, so it picks nothing. */
  spaceHeld: () => boolean;
  /** Tells the camera a drag that edge pans started (`active`) or ended. */
  edgeDrag: (active: boolean) => void;
};

// req: drag.cursor
type Cursor = "default" | "grab" | "grabbing";

/** The modifier keys held during a press. */
export type Modifiers = { shift: boolean; alt: boolean };

type MoveEvent = Extract<DragEvent, { type: "move" }>;

/** The modifier keys a drag reads live: Shift, and Ctrl or Meta, which skip snapping. */
export type DragKeys = { shift: boolean; snapKeys: boolean };

export type DragController = {
  press(point: ScreenPoint, modifiers: Modifiers): boolean;
  move(point: ScreenPoint | null, keys: DragKeys): void;
  /** Shift, Ctrl or Meta pressed or released without the pointer moving. */
  keys(held: DragKeys): void;
  release(): void;
  cancel(): void;
  frame(): void;
  busy(): boolean;
  /** Sets the cursor for what is under the pointer. */
  hover(): void;
  /** The stands being dragged. */
  held(): Held;
  /** Another player changed the game: the preview follows it at the next frame. */
  gameChanged(): void;
};

type ControllerOptions = Omit<DragInputOptions, "camera"> & {
  picker: Picker;
  /** Whether a selection box is pressed: the cursor stays default meanwhile. */
  boxing: () => boolean;
  /** Whether loose tokens are dragged: the cursor stays `grabbing` meanwhile. */
  looseDragging: () => boolean;
};

type GroupDrawer = {
  /** Draws each listed stand where the drag state puts it. */
  draw(standIds: readonly EntityId[], state: DragState): void;
};

// req: select.highlight, ground.stands, token.discs-draw
function createGroupDrawer(scene: Scene, store: GameStore, invalidate: () => void): GroupDrawer {
  return {
    draw(standIds, state) {
      const game = store.getState();
      const listed = new Set(standIds);
      const drawn = game.stands
        .filter((stand) => listed.has(stand.id))
        .map((stand) => ({ ...stand, ...drawnStand(state, stand, game) }));
      if (drawStands(scene, game, drawn)) {
        invalidate();
      }
    },
  };
}

const HANDLE_NAMES = [ROTATE_HANDLE_NAME, ...WHEEL_HANDLE_NAMES];

// req: drag.cursor, rotate.drag, wheel.release
export function hoverCursor(
  picker: Picker,
  pointer: ScreenPoint | null,
  { boxing }: { boxing: boolean },
): Cursor {
  if (pointer === null || boxing) {
    return "default";
  }
  const overHandle = HANDLE_NAMES.some((name) => picker.handleAt(pointer, name));
  return overHandle || overPiece(picker, pointer) ? "grab" : "default";
}

// req: drag.cursor, drag.empty-table, select.box
/** Whether a stand or a loose token is under the point. */
export function overPiece(picker: Picker, point: ScreenPoint): boolean {
  return picker.standAt(point) !== null || picker.looseAt(point) !== null;
}

// req: drag.swap
// Only a swap needs the stand under the pointer, looking through the dragged one.
function swapCandidate(picker: Picker, state: DragState, at: ScreenPoint): EntityId | null {
  return state.kind === "dragging" && state.swap !== undefined
    ? picker.standAt(at, state.standIds[0])
    : null;
}

// req: drag.move
/** The press on the stand at a screen point, or null over empty table. */
function pressEvent(picker: Picker, point: ScreenPoint, modifiers: Modifiers): DragEvent | null {
  const standId = picker.standAt(point);
  const grabbed = standId === null ? null : picker.tableAt(point);
  return standId === null || grabbed === null
    ? null
    : { type: "press", standId, point: grabbed, ...modifiers };
}

// req: drag.straight, snap.skip
/** A move to a table point: it snaps while the "Snap" toggle is on and neither Ctrl nor Meta is held. */
function moveEvent(
  point: MoveEvent["point"],
  keys: DragKeys,
  snap: SnapStore,
  hoverStandId: EntityId | null,
): MoveEvent {
  return {
    type: "move",
    point,
    shift: keys.shift,
    snap: snap.getState() && !keys.snapKeys,
    hoverStandId,
  };
}

// req: drag.ghost, drag.swap
/** Publishes a drag step: the drag state, the swap target, and the selection change to apply. */
function publish({ dragStore, hover, selection }: ControllerOptions, result: DragResult) {
  const { state, select } = result;
  dragStore.setDrag(state);
  hover.set({ swapTargetId: state.kind === "dragging" ? (state.swap?.targetId ?? null) : null });
  if (select !== undefined) {
    selection.dispatch(select);
  }
}

// req: drag.move, drag.cursor, camera.edge-pan, online.interrupt
export function createDragController(options: ControllerOptions): DragController {
  const { canvas, scene, store, selection, invalidate, picker, enabled, boxing, snap } = options;
  const drawer = createGroupDrawer(scene, store, invalidate);
  let state: DragState = IDLE_DRAG;
  let pointer: ScreenPoint | null = null;
  // req: drag.straight, snap.skip
  let keys: DragKeys = { shift: false, snapKeys: false };
  // Stepping back from a taken end can be costly: moves only mark the preview stale, and it
  // runs once per frame (and once more on release, to end where the pointer last was).
  let stale = false;

  // req: measure.exclusive
  // In measure mode the cursor belongs to the measure edge.
  const hover = () => {
    if (enabled() && !options.looseDragging() && state.kind !== "dragging") {
      showCursor(canvas, hoverCursor(picker, pointer, { boxing: boxing() }));
    }
  };
  const markStale = () => {
    if (state.kind === "dragging") {
      stale = true;
      invalidate();
    }
  };
  const reduce = (event: DragEvent) => {
    const result = reduceDrag(state, event, store.getState(), selection.getSelection());
    state = result.state;
    publish(options, result);
    return result;
  };
  // req: drag.clamp, drag.contact
  const follow = () => {
    stale = false;
    const point = pointer === null ? null : picker.tableAt(pointer);
    if (state.kind === "dragging" && pointer !== null && point !== null) {
      const hoverStandId = swapCandidate(picker, state, pointer);
      reduce(moveEvent(point, keys, snap, hoverStandId));
      if (state.kind === "dragging") {
        drawer.draw(state.standIds, state);
      }
    }
  };
  // req: drag.cancel
  // A cancel, or a command that fails, leaves the group drawn at the preview: put it back.
  const end = (event: DragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    if (stale) {
      follow();
    }
    const { standIds } = state;
    const { command } = reduce(event);
    if (command === undefined || !store.dispatch(command).ok) {
      drawer.draw(standIds, IDLE_DRAG);
    }
    hover();
  };
  return {
    press(point, modifiers) {
      pointer = point;
      const event = pressEvent(picker, point, modifiers);
      if (event === null || reduce(event).state.kind !== "dragging") {
        return false;
      }
      showCursor(canvas, "grabbing" satisfies Cursor);
      return true;
    },
    move(point, held) {
      pointer = point;
      keys = held;
      hover();
      markStale();
    },
    keys(held) {
      if (held.shift !== keys.shift || held.snapKeys !== keys.snapKeys) {
        markStale();
      }
      keys = held;
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame: follow,
    busy: () => state.kind === "dragging",
    hover,
    held: () => (state.kind === "dragging" ? { stands: state.standIds } : NOTHING_HELD),
    gameChanged: markStale,
  };
}
