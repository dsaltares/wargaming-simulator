import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import {
  IDLE_TERRAIN_DRAG,
  reduceTerrainDrag,
  type TerrainDragEvent,
  type TerrainDragState,
} from "#/logic/terrain-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { listen, listenOnWindow, type Remove } from "./listen.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { TERRAIN_HIGHLIGHT_PREFIX } from "./terrain/terrain-highlight.tsx";
import { TERRAIN_PREFIX } from "./terrain/terrain-layer.tsx";
import { selectPieces, type TerrainStore } from "./terrain-store.ts";
import { toThree } from "./three-mapping.ts";

export type TerrainInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  store: GameStore;
  terrain: TerrainStore;
  hover: HoverStore;
  invalidate: () => void;
};

export type TerrainInputEdge = FrameEdge & {
  /** Whether pieces are being dragged: keys then belong to the drag. */
  busy(): boolean;
  dispose(): void;
};

type Press = { at: ScreenPoint; pieceId: EntityId | null; shift: boolean };

// req: terrain-drag.cursor
type Cursor = "default" | "grab" | "grabbing";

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

function isPieceButton(event: PointerEvent): boolean {
  return event.button === 0 && !event.ctrlKey;
}

// req: terrain-select.click
/** A left press and release without moving, Ctrl not held, is a click: it goes to the selection. */
function listenToClicks(options: TerrainInputOptions, picker: Picker): Remove[] {
  const { canvas, terrain, store } = options;
  let pressed: Press | null = null;
  const forget = () => {
    pressed = null;
  };
  return [
    listen(canvas, "pointerdown", (event) => {
      if (!isPieceButton(event) || !terrain.getTerrain().mode) {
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
    const on = point !== null && terrain.getTerrain().mode && !busy();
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
function createDragController(options: TerrainInputOptions, picker: Picker): DragController {
  const { canvas, scene, store, terrain, invalidate } = options;
  const preview = createPreview(scene, invalidate);
  let state: TerrainDragState = IDLE_TERRAIN_DRAG;
  let pointer: ScreenPoint | null = null;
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
  // In other modes the cursor belongs to their edges; during a drag it stays `grabbing`.
  const hover = () => {
    if (piecesLive(terrain) && state.kind === "idle") {
      canvas.style.cursor = hoverCursor(picker, store, pointer) satisfies Cursor;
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
      const pressed = pressEvent(picker, store, pointer, event.shiftKey);
      if (pressed === null || reduce(pressed).state.kind !== "dragging") {
        return;
      }
      canvas.style.cursor = "grabbing" satisfies Cursor;
      if (event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    },
    move(point) {
      pointer = point;
      const at = point === null ? null : picker.tableAt(point);
      if (state.kind !== "dragging") {
        hover();
      } else if (at !== null) {
        reduce({ type: "move", point: at });
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    hover,
    frame: () => preview.draw(state),
    busy: () => state.kind === "dragging",
  };
}

// req: terrain-drag.move, terrain-drag.cursor
/** Presses on pieces start a drag, moves follow it, and the release or Escape ends it. */
function listenToDrag(options: TerrainInputOptions, drag: DragController): Remove[] {
  const { canvas, terrain } = options;
  return [
    listen(canvas, "pointerdown", (event) => {
      if (isPieceButton(event) && piecesLive(terrain)) {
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

// req: terrain-select.click, terrain-label.hover, terrain-mode.exclusive, terrain-drag.move
// req: terrain-drag.cursor
/** The left button picks and drags pieces while terrain mode is on (design §4). */
export function attachTerrainInput(options: TerrainInputOptions): TerrainInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const drag = createDragController(options, picker);
  const removers = [
    ...listenToClicks(options, picker),
    // Registered after the drag starts, so a press that starts one hides the label.
    ...listenToDrag(options, drag),
    ...listenToHover(options, picker, drag.busy),
  ];
  return {
    update: drag.frame,
    busy: drag.busy,
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
