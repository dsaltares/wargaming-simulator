import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import {
  type DragEvent,
  type DragResult,
  type DragState,
  drawnStand,
  IDLE_DRAG,
  reduceDrag,
} from "#/logic/drag.ts";
import { type LooseHit, type StandHit, unitHolding } from "#/logic/selection.ts";
import { type BoxController, createBoxController } from "./box-controller.ts";
import { showCursor } from "./canvas-cursor.ts";
import type { DragStore } from "./drag-store.ts";
import { createEdgeDragSync, listenToEdgeDrag } from "./edge-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { groundPose, placeAt } from "./ground-pose.ts";
import type { HoverStore } from "./hover-store.ts";
import { listen, listenOnWindow, type Remove } from "./listen.ts";
import { createLooseDragController, type LooseDragController } from "./loose-drag-controller.ts";
import { packOf } from "./pack-hooks.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { isLeftPress } from "./press-owner.ts";
import { createRotateController, type RotateController, standTurns } from "./rotate-controller.ts";
import { ROTATE_HANDLE_NAME, WHEEL_HANDLE_NAMES } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import type { SnapStore } from "./snap-store.ts";
import { DRAWN_PARTS } from "./stand-mesh.tsx";
import { drawTokenRows } from "./token-preview.ts";
import type { UnitsStore } from "./units-store.ts";
import { wheelTurns } from "./wheel-turns.ts";

export type DragInputEdge = FrameEdge & {
  /** Whether a stand is being dragged or turned, or a selection box has moved. */
  busy(): boolean;
  /** Re-reads `enabled()`: sets the cursor and redraws the handle for it. */
  refresh(): void;
  dispose(): void;
};

export type DragInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  store: GameStore;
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
type Modifiers = { shift: boolean; alt: boolean };

type MoveEvent = Extract<DragEvent, { type: "move" }>;

/** The modifier keys a drag reads live: Shift, and Ctrl or Meta, which skip snapping. */
type DragKeys = { shift: boolean; snapKeys: boolean };

type DragController = {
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
};

type ControllerOptions = Omit<DragInputOptions, "camera"> & {
  picker: Picker;
  /** Whether a selection box is pressed: the cursor stays default meanwhile. */
  boxing: () => boolean;
  /** Whether loose tokens are dragged: the cursor stays `grabbing` meanwhile. */
  looseDragging: () => boolean;
};

type ClickWatcher = {
  press(point: ScreenPoint, modifiers: Modifiers): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  forget(): void;
};

// req: select.click, loose.select
/**
 * The stand at a screen point and the unit holding it, else the loose token there, or null over
 * empty table: a stand wins over a token.
 */
function hitAt(picker: Picker, store: GameStore, point: ScreenPoint): StandHit | LooseHit | null {
  const standId = picker.standAt(point);
  if (standId === null) {
    const looseId = picker.looseAt(point);
    return looseId === null ? null : { looseId };
  }
  const unit = unitHolding(store.getState(), standId);
  return unit === undefined ? null : { standId, unitId: unit.id };
}

// req: select.click, select.toggle
/** A left press and release without moving is a click: it goes to the selection. */
function createClickWatcher(
  picker: Picker,
  store: GameStore,
  selection: SelectionStore,
): ClickWatcher {
  let pressed: ({ at: ScreenPoint; hit: StandHit | LooseHit | null } & Modifiers) | null = null;
  return {
    press(point, modifiers) {
      pressed = { at: point, hit: hitAt(picker, store, point), ...modifiers };
    },
    move(point) {
      if (point === null || (pressed !== null && !samePixel(point, pressed.at))) {
        pressed = null;
      }
    },
    release() {
      if (pressed !== null) {
        const { hit, shift, alt } = pressed;
        pressed = null;
        selection.dispatch({ type: "click", hit, shift, alt });
      }
    },
    forget() {
      pressed = null;
    },
  };
}

function samePixel(a: ScreenPoint, b: ScreenPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

type GroupDrawer = {
  /** Draws each listed stand where the drag state puts it. */
  draw(standIds: readonly EntityId[], state: DragState): void;
};

// req: select.highlight, ground.stands, token.discs-draw
// The outlines are the stand group's siblings, so they are moved along with it.
function createGroupDrawer(scene: Scene, store: GameStore, invalidate: () => void): GroupDrawer {
  const place = (terrain: readonly TerrainPiece[], stand: Stand) => {
    for (const { prefix, lift } of DRAWN_PARTS) {
      const object = scene.getObjectByName(`${prefix}${stand.id}`);
      if (
        object !== undefined &&
        placeAt(object, groundPose(terrain, stand.position, stand.facing, lift))
      ) {
        invalidate();
      }
    }
  };
  return {
    draw(standIds, state) {
      const game = store.getState();
      const listed = new Set(standIds);
      const drawn = game.stands
        .filter((stand) => listed.has(stand.id))
        .map((stand) => ({ ...stand, ...drawnStand(state, stand, game) }));
      for (const stand of drawn) {
        place(game.terrain, stand);
      }
      if (drawTokenRows(scene, game, drawn)) {
        invalidate();
      }
    },
  };
}

const HANDLE_NAMES = [ROTATE_HANDLE_NAME, ...WHEEL_HANDLE_NAMES];

// req: drag.cursor, rotate.drag, wheel.release
function hoverCursor(picker: Picker, pointer: ScreenPoint | null, boxing: boolean): Cursor {
  if (pointer === null || boxing) {
    return "default";
  }
  const overHandle = HANDLE_NAMES.some((name) => picker.handleAt(pointer, name));
  return overHandle || overPiece(picker, pointer) ? "grab" : "default";
}

// req: drag.cursor, drag.empty-table, select.box
/** Whether a stand or a loose token is under the point. */
function overPiece(picker: Picker, point: ScreenPoint): boolean {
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

// req: drag.move, drag.cursor, camera.edge-pan
function createDragController(options: ControllerOptions): DragController {
  const { canvas, scene, store, selection, invalidate, picker, enabled, boxing, snap } = options;
  const { looseDragging } = options;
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
    if (enabled() && !looseDragging()) {
      showCursor(canvas, hoverCursor(picker, pointer, boxing()));
    }
  };
  const markStale = () => {
    stale = true;
    invalidate();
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
      if (state.kind !== "dragging") {
        hover();
      } else {
        markStale();
      }
    },
    keys(held) {
      const changed = held.shift !== keys.shift || held.snapKeys !== keys.snapKeys;
      if (changed && state.kind === "dragging") {
        markStale();
      }
      keys = held;
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame: follow,
    busy: () => state.kind === "dragging",
    hover,
  };
}

type Gestures = {
  drag: DragController;
  loose: LooseDragController;
  rotate: RotateController;
  wheel: RotateController;
  box: BoxController;
  click: ClickWatcher;
  enabled: () => boolean;
  spaceHeld: () => boolean;
  /** Whether the game's pack has formations, read at each press: Alt picks stands only then. */
  formations: () => boolean;
};

// req: drag.move, drag.alt, drag.empty-table, camera.orbit, select.click, select.toggle
// req: rotate.drag, wheel.swing, select.box, loose.drag
/**
 * The gesture a left press starts: a turn, a wheel, a stand drag, a token drag or a selection box;
 * whether it did.
 */
function startGesture(
  gestures: Gestures,
  picker: Picker,
  point: ScreenPoint,
  modifiers: Modifiers,
): boolean {
  const { drag, loose, rotate, wheel, box } = gestures;
  if (rotate.press(point) || wheel.press(point) || drag.press(point, modifiers)) {
    return true;
  }
  if (loose.press(point, modifiers.shift)) {
    return true;
  }
  return !overPiece(picker, point) && box.press(point, modifiers);
}

// req: drag.move, drag.alt, drag.empty-table, camera.orbit, select.click, select.toggle
// req: rotate.drag, wheel.swing, select.box
// req: measure.exclusive, pack.alt
/** A left press goes to the handles first, then to the stands, then to the selection. */
function press(canvas: HTMLCanvasElement, gestures: Gestures, picker: Picker, event: PointerEvent) {
  const { rotate, wheel, click, enabled, spaceHeld, formations } = gestures;
  if (!isLeftPress(event, spaceHeld) || !enabled()) {
    click.forget();
    return;
  }
  const point = pointIn(canvas, event);
  const modifiers = { shift: event.shiftKey, alt: event.altKey && formations() };
  const started = startGesture(gestures, picker, point, modifiers);
  if (rotate.busy() || wheel.busy()) {
    click.forget();
  } else {
    click.press(point, modifiers);
  }
  if (started && event.isTrusted) {
    // The release still arrives when it happens outside the view or the window.
    canvas.setPointerCapture(event.pointerId);
  }
}

// req: drag.move, drag.cancel, rotate.drag, wheel.release, select.box, loose.drag, drag.cursor
function release(gestures: Gestures) {
  gestures.rotate.release();
  gestures.wheel.release();
  gestures.drag.release();
  if (gestures.loose.busy()) {
    gestures.loose.release();
    gestures.drag.hover();
  }
  if (gestures.box.active()) {
    gestures.box.release();
    gestures.drag.hover();
  }
}

// req: drag.cancel, drag.straight, rotate.drag, wheel.swing, wheel.release, select.box
// req: snap.skip, loose.drag
function listenToKeys({ drag, loose, rotate, wheel, box }: Gestures): Remove[] {
  const keys = (event: KeyboardEvent) => {
    rotate.shift(event.shiftKey);
    wheel.shift(event.shiftKey);
    drag.keys(dragKeys(event));
  };
  return [
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        rotate.cancel();
        wheel.cancel();
        drag.cancel();
        if (loose.busy()) {
          loose.cancel();
          drag.hover();
        }
        if (box.active()) {
          box.cancel();
          drag.hover();
        }
      }
      keys(event);
    }),
    listenOnWindow("keyup", keys),
  ];
}

// req: drag.straight, snap.skip
function dragKeys(event: PointerEvent | KeyboardEvent): DragKeys {
  return { shift: event.shiftKey, snapKeys: event.ctrlKey || event.metaKey };
}

// req: select.click
// Windows Firefox opens its menu bar when a lone Alt is released: not while Alt picks a stand.
function listenToAltRelease(canvas: HTMLCanvasElement): Remove[] {
  let over = false;
  const enter = () => {
    over = true;
  };
  return [
    listen(canvas, "pointerenter", enter),
    listen(canvas, "pointermove", enter),
    listen(canvas, "pointerleave", () => {
      over = false;
    }),
    listenOnWindow("keyup", (event) => {
      if (over && event.key === "Alt") {
        event.preventDefault();
      }
    }),
  ];
}

// req: drag.move, drag.cancel, drag.empty-table, camera.orbit, select.click, select.toggle
// req: select.box, wheel.swing, loose.drag
function listenToDrag(canvas: HTMLCanvasElement, gestures: Gestures, picker: Picker): Remove[] {
  const { drag, loose, rotate, wheel, click, box } = gestures;
  const move = (point: ScreenPoint | null, event: PointerEvent) => {
    click.move(point);
    box.move(point);
    if (rotate.busy()) {
      rotate.move(point, event.shiftKey);
    } else if (wheel.busy()) {
      wheel.move(point, event.shiftKey);
    } else {
      loose.move(point);
      drag.move(point, dragKeys(event));
    }
  };
  return [
    listen(canvas, "pointerdown", (event) => press(canvas, gestures, picker, event)),
    listen(canvas, "pointermove", (event) => move(viewPoint(canvas, event), event)),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        release(gestures);
        click.release();
      }
    }),
    listen(canvas, "lostpointercapture", () => release(gestures)),
    listen(canvas, "pointerleave", (event) => move(null, event)),
    ...listenToKeys(gestures),
  ];
}

// req: unit.label, loose.select
/**
 * Publishes the stand under the pointer, else the loose token there: none over empty table or
 * while a drag or turn is on.
 */
function listenToHover(
  canvas: HTMLCanvasElement,
  picker: Picker,
  hover: HoverStore,
  busy: () => boolean,
): Remove[] {
  const track = (point: ScreenPoint | null) => {
    const at = busy() ? null : point;
    const standId = at === null ? null : picker.standAt(at);
    const looseId = at === null || standId !== null ? null : picker.looseAt(at);
    hover.set({ standId, looseId });
  };
  const trackEvent = (event: PointerEvent) => track(viewPoint(canvas, event));
  return [
    listen(canvas, "pointerdown", trackEvent),
    listen(canvas, "pointermove", trackEvent),
    listen(canvas, "pointerup", trackEvent),
    listen(canvas, "pointerleave", () => track(null)),
  ];
}

// req: drag.cursor, rotate.drag, wheel.swing
/** What the rotate and wheel controllers share: the cursor they show while grabbing or hovering. */
function turningOptions(options: DragInputOptions, picker: Picker, box: BoxController) {
  const { canvas, enabled } = options;
  return {
    ...options,
    picker,
    grabbing: () => {
      showCursor(canvas, "grabbing");
    },
    hover: (point: ScreenPoint | null) => {
      if (enabled()) {
        showCursor(canvas, hoverCursor(picker, point, box.active()));
      }
    },
  };
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan, select.click
// req: rotate.handle, rotate.drag, measure.exclusive, unit.label, select.box, wheel.handles
// req: wheel.swing, wheel.snap, wheel.release, camera.drag-pan, loose.drag
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const { canvas, scene, selection, hover, invalidate, enabled, spaceHeld } = options;
  const picker = createPicker(canvas, options.camera, scene);
  const box = createBoxController({ ...options, picker, element: options.selectionBox });
  const loose = createLooseDragController({ ...options, picker });
  const drag = createDragController({
    ...options,
    picker,
    boxing: box.active,
    looseDragging: loose.busy,
  });
  const turning = turningOptions(options, picker, box);
  const dragging = () => drag.busy() || loose.busy() || box.busy();
  // req: rotate.handle
  // A wheel in progress hides the rotate handle; `wheel` is only read once a frame is drawn.
  const rotate: RotateController = createRotateController({
    ...turning,
    handleNames: [ROTATE_HANDLE_NAME],
    subject: standTurns({ ...options, dragging: (): boolean => dragging() || wheel.busy() }),
  });
  // req: wheel.handles, wheel.swing
  const wheel: RotateController = createRotateController({
    ...turning,
    handleNames: WHEEL_HANDLE_NAMES,
    subject: wheelTurns({ ...options, busy: () => dragging() || rotate.busy() }),
  });
  const click = createClickWatcher(picker, options.store, selection);
  drag.hover();
  const formations = () => packOf(options.store).formations;
  const gestures = { drag, loose, rotate, wheel, box, click, enabled, spaceHeld, formations };
  const busy = () => dragging() || rotate.busy() || wheel.busy();
  const edgeDrag = createEdgeDragSync(dragging, options.edgeDrag);
  // Pressing, releasing or selecting can show or hide the handle: draw a frame to place it.
  const removers = [
    ...listenToDrag(canvas, gestures, picker),
    ...listenToAltRelease(canvas),
    // Registered after the gestures, so a press that starts a drag or turn already counts as busy.
    ...listenToHover(canvas, picker, hover, busy),
    hover.subscribe(() => invalidate()),
    listen(canvas, "pointerdown", invalidate),
    listen(canvas, "pointerup", invalidate),
    selection.subscribe(() => invalidate()),
    // Registered after the gestures, so it sees the drag a press started or Escape cancelled.
    ...listenToEdgeDrag(canvas, edgeDrag),
  ];
  return {
    update: () => {
      drag.frame();
      loose.frame();
      rotate.frame();
      wheel.frame();
      box.frame();
    },
    busy,
    refresh() {
      drag.hover();
      invalidate();
    },
    dispose() {
      for (const remove of removers) {
        remove();
      }
      edgeDrag.dispose();
      options.dragStore.setDrag(IDLE_DRAG);
      options.dragStore.setWheel(null);
      options.dragStore.setLoose([]);
      box.dispose();
    },
  };
}
