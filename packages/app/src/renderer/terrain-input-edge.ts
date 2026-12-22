import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Camera, Line, type Scene } from "three";
import type { ScreenPoint, TablePoint } from "#/logic/camera-input.ts";
import {
  IDLE_TERRAIN_DRAG,
  reduceTerrainDrag,
  type TerrainDragEvent,
  type TerrainDragState,
} from "#/logic/terrain-drag.ts";
import { showCursor } from "./canvas-cursor.ts";
import { createEdgeDragSync, listenToEdgeDrag } from "./edge-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { listen, listenOnWindow, type Remove } from "./listen.ts";
import { PATH_DRAW_LIFT, PATH_DRAW_POINTER_NAME } from "./path-draw-mesh.tsx";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { pieceTurns } from "./piece-turns.ts";
import { isLeftPress } from "./press-owner.ts";
import { createRotateController, type RotateController } from "./rotate-controller.ts";
import { TERRAIN_ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import type { SnapStore } from "./snap-store.ts";
import { TERRAIN_HIGHLIGHT_PREFIX } from "./terrain/terrain-highlight.tsx";
import { TERRAIN_PREFIX } from "./terrain/terrain-layer.tsx";
import { addDrawnPoint, finishDrawing, selectPieces, type TerrainStore } from "./terrain-store.ts";
import { toThree } from "./three-mapping.ts";

export type TerrainInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  store: GameStore;
  terrain: TerrainStore;
  hover: HoverStore;
  /** Whether snapping is on: read at each move, as the "Snap" toggle sets it. */
  snap: SnapStore;
  invalidate: () => void;
  /** Whether Space is held: a left press then pans the view, so it picks nothing. */
  spaceHeld: () => boolean;
  /** Tells the camera a drag that edge pans started (`active`) or ended. */
  edgeDrag: (active: boolean) => void;
};

export type TerrainInputEdge = FrameEdge & {
  /** Whether pieces are dragged or turned, or a path drawn: keys then belong to that. */
  busy(): boolean;
  dispose(): void;
};

type Press = { at: ScreenPoint; pieceId: EntityId | null; shift: boolean };

// req: terrain-drag.cursor, path-draw.points
type Cursor = "default" | "grab" | "grabbing" | "crosshair";

const NO_OFFSET: Point = { x: 0, y: 0 };

function samePixel(a: ScreenPoint, b: ScreenPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

function getTable(store: GameStore) {
  return store.getState().table;
}

/** Whether the left button picks and drags pieces: terrain mode on, no path being drawn. */
function piecesLive(terrain: TerrainStore): boolean {
  const { mode, drawing } = terrain.getTerrain();
  return mode && drawing === null;
}

// req: terrain-select.click
/** A left press and release without moving, Ctrl not held, is a click: it goes to the selection. */
function listenToClicks(
  options: TerrainInputOptions,
  picker: Picker,
  turning: () => boolean,
): Remove[] {
  const { canvas, terrain, store } = options;
  let pressed: Press | null = null;
  const forget = () => {
    pressed = null;
  };
  return [
    listen(canvas, "pointerdown", (event) => {
      // A press on the rotate handle starts a turn, never a click.
      if (!isLeftPress(event, options.spaceHeld) || !piecesLive(terrain) || turning()) {
        return;
      }
      const at = pointIn(canvas, event);
      pressed = { at, pieceId: picker.pieceAt(at, getTable(store)), shift: event.shiftKey };
    }),
    listen(canvas, "pointermove", (event) => {
      const point = viewPoint(canvas, event);
      if (pressed !== null && (point === null || !samePixel(point, pressed.at))) {
        forget();
      }
    }),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0 && pressed !== null) {
        const { pieceId, shift } = pressed;
        forget();
        selectPieces(terrain, { type: "click", pieceId, shift });
      }
    }),
    listen(canvas, "pointerleave", forget),
    terrain.subscribe(() => {
      if (!terrain.getTerrain().mode) {
        forget();
      }
    }),
  ];
}

// req: terrain-label.hover, terrain-mode.exclusive
/** Publishes the piece under the pointer in terrain mode; none outside it, off the view or in a drag. */
function listenToHover(options: TerrainInputOptions, picker: Picker, busy: () => boolean) {
  const { canvas, terrain, hover, store } = options;
  const track = (point: ScreenPoint | null) => {
    const on = point !== null && piecesLive(terrain) && !busy();
    hover.setHoveredPiece(on ? picker.pieceAt(point, getTable(store)) : null);
  };
  const trackEvent = (event: PointerEvent) => track(viewPoint(canvas, event));
  return [
    listen(canvas, "pointerdown", trackEvent),
    listen(canvas, "pointermove", trackEvent),
    listen(canvas, "pointerup", trackEvent),
    listen(canvas, "pointerleave", () => track(null)),
    terrain.subscribe(() => {
      if (!terrain.getTerrain().mode) {
        track(null);
      }
    }),
  ];
}

type Preview = {
  /** Draws the dragged pieces and their outlines moved by the drag's offset, the rest in place. */
  draw(state: TerrainDragState): void;
};

// req: terrain-drag.move
// Each piece's group and outline hold table coordinates, so moving them by the offset is the preview.
function createPreview(scene: Scene, invalidate: () => void): Preview {
  let moved: readonly EntityId[] = [];
  const place = (id: EntityId, offset: Point) => {
    for (const prefix of [TERRAIN_PREFIX, TERRAIN_HIGHLIGHT_PREFIX]) {
      const object = scene.getObjectByName(`${prefix}${id}`);
      const [x, y, z] = toThree(offset);
      if (object !== undefined && !object.position.equals({ x, y, z })) {
        object.position.set(x, y, z);
        invalidate();
      }
    }
  };
  return {
    draw(state) {
      const dragged = state.kind === "dragging" ? state.pieceIds : [];
      for (const id of moved) {
        if (!dragged.includes(id)) {
          place(id, NO_OFFSET);
        }
      }
      for (const id of dragged) {
        place(id, state.kind === "dragging" ? state.offset : NO_OFFSET);
      }
      moved = dragged;
    },
  };
}

type DragController = {
  press(event: PointerEvent): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  /** Sets the cursor for what is under the pointer. */
  hover(): void;
  frame(): void;
  busy(): boolean;
};

// req: terrain-drag.cursor
function hoverCursor(picker: Picker, store: GameStore, pointer: ScreenPoint | null): Cursor {
  if (pointer === null) {
    return "default";
  }
  return picker.pieceAt(pointer, getTable(store)) === null ? "default" : "grab";
}

// req: terrain-drag.move
/** The press on the piece at a screen point, or null over empty table. */
function pressEvent(
  picker: Picker,
  store: GameStore,
  point: ScreenPoint,
  shift: boolean,
): TerrainDragEvent | null {
  const pieceId = picker.pieceAt(point, getTable(store));
  const grabbed = pieceId === null ? null : picker.tableAt(point);
  return pieceId === null || grabbed === null
    ? null
    : { type: "press", pieceId, point: grabbed, shift };
}

// req: terrain-drag.move, terrain-drag.cursor
function createDragController(
  options: TerrainInputOptions,
  picker: Picker,
  turning: () => boolean,
): DragController {
  const { canvas, scene, store, terrain, invalidate } = options;
  const preview = createPreview(scene, invalidate);
  let state: TerrainDragState = IDLE_TERRAIN_DRAG;
  let pointer: ScreenPoint | null = null;
  let followed: TablePoint | null = null;
  const reduce = (event: TerrainDragEvent) => {
    const view = terrain.getTerrain();
    const result = reduceTerrainDrag(state, event, store.getState(), view.selection);
    state = result.state;
    if (result.select !== undefined) {
      terrain.setTerrain({ ...view, selection: result.select });
    }
    invalidate();
    return result;
  };
  // req: terrain-drag.move, terrain-drag.edge, camera.edge-pan
  // Each frame too, so the pieces stay under the pointer while edge panning moves the camera.
  const follow = () => {
    const at = pointer === null || state.kind !== "dragging" ? null : picker.tableAt(pointer);
    if (at !== null && (followed === null || at.x !== followed.x || at.y !== followed.y)) {
      followed = at;
      reduce({ type: "move", point: at, snap: options.snap.getSnap() });
    }
  };
  // In other modes the cursor belongs to their edges; during a drag it stays `grabbing`.
  const hover = () => {
    if (piecesLive(terrain) && state.kind === "idle" && !turning()) {
      showCursor(canvas, hoverCursor(picker, store, pointer) satisfies Cursor);
    }
  };
  const end = (event: TerrainDragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    const { command } = reduce(event);
    if (command !== undefined) {
      store.dispatch(command);
    }
    hover();
  };
  return {
    press(event) {
      pointer = pointIn(canvas, event);
      followed = null;
      const pressed = pressEvent(picker, store, pointer, event.shiftKey);
      if (pressed === null || reduce(pressed).state.kind !== "dragging") {
        return;
      }
      showCursor(canvas, "grabbing" satisfies Cursor);
      if (event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    },
    move(point) {
      pointer = point;
      if (state.kind !== "dragging") {
        hover();
      } else {
        follow();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    hover,
    frame() {
      follow();
      preview.draw(state);
    },
    busy: () => state.kind === "dragging",
  };
}

// req: terrain-drag.move, terrain-drag.cursor
/** Presses on pieces start a drag, moves follow it, and the release or Escape ends it. */
function listenToDrag(
  options: TerrainInputOptions,
  drag: DragController,
  turning: () => boolean,
): Remove[] {
  const { canvas, terrain } = options;
  return [
    listen(canvas, "pointerdown", (event) => {
      if (isLeftPress(event, options.spaceHeld) && piecesLive(terrain) && !turning()) {
        drag.press(event);
      }
    }),
    listen(canvas, "pointermove", (event) => drag.move(viewPoint(canvas, event))),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        drag.release();
      }
    }),
    listen(canvas, "lostpointercapture", drag.release),
    listen(canvas, "pointerleave", () => drag.move(null)),
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        drag.cancel();
      }
    }),
    terrain.subscribe(() => {
      if (!terrain.getTerrain().mode) {
        drag.cancel();
      }
      drag.hover();
    }),
  ];
}

// req: terrain-turn.handle
/** A press on the rotate handle starts a turn, moves follow it, and the release or Escape ends it. */
function listenToTurn(options: TerrainInputOptions, rotate: RotateController): Remove[] {
  const { canvas, terrain, invalidate } = options;
  const shift = (event: KeyboardEvent) => rotate.shift(event.shiftKey);
  return [
    listen(canvas, "pointerdown", (event) => {
      const pressed = isLeftPress(event, options.spaceHeld) && piecesLive(terrain);
      if (pressed && rotate.press(pointIn(canvas, event)) && event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    }),
    listen(canvas, "pointermove", (event) => {
      if (rotate.busy()) {
        rotate.move(viewPoint(canvas, event), event.shiftKey);
      }
    }),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        rotate.release();
      }
    }),
    listen(canvas, "lostpointercapture", rotate.release),
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        rotate.cancel();
      }
      shift(event);
    }),
    listenOnWindow("keyup", shift),
    terrain.subscribe(() => {
      if (!terrain.getTerrain().mode) {
        rotate.cancel();
      }
      // Selecting, or switching the mode, shows or hides the handle: draw a frame to place it.
      invalidate();
    }),
  ];
}

// req: terrain-turn.handle
function createPieceRotate(
  options: TerrainInputOptions,
  picker: Picker,
  drag: () => DragController,
): RotateController {
  const { canvas, scene, terrain } = options;
  return createRotateController({
    ...options,
    picker,
    handleNames: [TERRAIN_ROTATE_HANDLE_NAME],
    subject: pieceTurns({ scene, terrain, dragging: () => drag().busy() }),
    grabbing: () => {
      showCursor(canvas, "grabbing" satisfies Cursor);
    },
    hover: () => drag().hover(),
  });
}

// req: path-draw.points
/** Draws the line from the path's last point to the pointer, or hides it. */
function drawPointerLine(options: TerrainInputOptions, pointer: TablePoint | null): void {
  const line = options.scene.getObjectByName(PATH_DRAW_POINTER_NAME);
  if (!(line instanceof Line)) {
    return;
  }
  const last = options.terrain.getTerrain().drawing?.points.at(-1);
  const shown = pointer !== null && last !== undefined;
  if (shown) {
    const position = line.geometry.getAttribute("position");
    position.setXYZ(0, ...toThree(last, PATH_DRAW_LIFT));
    position.setXYZ(1, ...toThree(pointer, PATH_DRAW_LIFT));
    position.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }
  if (shown || line.visible) {
    line.visible = shown;
    options.invalidate();
  }
}

type DrawingInput = { removers: Remove[]; frame(): void };

// req: path-draw.points, path-draw.finish
/**
 * While a path is drawn, a left click adds the table point under the pointer, a double-click
 * adds its point and finishes the path, and the cursor is a crosshair.
 */
function listenToDrawing(options: TerrainInputOptions, picker: Picker): DrawingInput {
  const { canvas, terrain, store, invalidate } = options;
  const drawing = () => terrain.getTerrain().drawing !== null;
  let pressed: ScreenPoint | null = null;
  let pointer: TablePoint | null = null;
  const track = (point: ScreenPoint | null) => {
    pointer = drawing() && point !== null ? picker.tableAt(point) : null;
    invalidate();
  };
  const add = (point: ScreenPoint) => {
    const at = picker.tableAt(point);
    if (at !== null) {
      addDrawnPoint({ terrain, store }, at);
    }
  };
  const removers = [
    listen(canvas, "pointerdown", (event) => {
      pressed = isLeftPress(event, options.spaceHeld) && drawing() ? pointIn(canvas, event) : null;
    }),
    listen(canvas, "pointermove", (event) => {
      const point = viewPoint(canvas, event);
      if (pressed !== null && (point === null || !samePixel(point, pressed))) {
        pressed = null;
      }
      track(point);
    }),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0 && pressed !== null && drawing()) {
        add(pressed);
      }
      pressed = null;
    }),
    listen(canvas, "dblclick", (event) => {
      if (event.button === 0 && !options.spaceHeld() && drawing()) {
        add(pointIn(canvas, event));
        finishDrawing({ terrain, store });
      }
    }),
    listen(canvas, "pointerleave", () => {
      pressed = null;
      track(null);
    }),
    terrain.subscribe(() => {
      if (drawing()) {
        showCursor(canvas, "crosshair" satisfies Cursor);
      } else {
        pointer = null;
      }
      invalidate();
    }),
  ];
  return { removers, frame: () => drawPointerLine(options, pointer) };
}

// req: terrain-select.click, terrain-label.hover, terrain-mode.exclusive, terrain-drag.move
// req: terrain-drag.cursor, terrain-turn.handle, path-draw.points, path-draw.finish, camera.drag-pan
/** The left button picks, drags and turns pieces, or draws a path, in terrain mode (design §4). */
export function attachTerrainInput(options: TerrainInputOptions): TerrainInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const rotate = createPieceRotate(options, picker, () => drag);
  const drag = createDragController(options, picker, rotate.busy);
  const drawing = listenToDrawing(options, picker);
  const busy = () => drag.busy() || rotate.busy() || options.terrain.getTerrain().drawing !== null;
  const edgeDrag = createEdgeDragSync(drag.busy, options.edgeDrag);
  const removers = [
    ...drawing.removers,
    // Registered first, so a press on the handle is seen as a turn by the clicks and the drag.
    ...listenToTurn(options, rotate),
    ...listenToClicks(options, picker, rotate.busy),
    // Registered after the drag and turn start, so a press that starts one hides the label.
    ...listenToDrag(options, drag, rotate.busy),
    ...listenToHover(options, picker, busy),
    // Registered after the drag, so it sees the drag a press started or Escape cancelled.
    ...listenToEdgeDrag(options.canvas, edgeDrag),
    options.terrain.subscribe(edgeDrag.sync),
  ];
  return {
    update() {
      drag.frame();
      rotate.frame();
      drawing.frame();
    },
    busy,
    dispose() {
      for (const remove of removers) {
        remove();
      }
      edgeDrag.dispose();
    },
  };
}
