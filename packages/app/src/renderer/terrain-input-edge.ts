import { type ScreenPoint, samePixel } from "#/logic/camera-input.ts";
import { cancelWhenCannotChange } from "./cannot-change.ts";
import { showCursor } from "./canvas-cursor.ts";
import { createEdgeDragSync, listenToEdgeDrag } from "./edge-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { listen, listenOnWindow, type Remove } from "./listen.ts";
import { cancelWhenOthersChange } from "./others-changes.ts";
import { listenToDrawing } from "./path-draw-input.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { pieceTurns } from "./piece-turns.ts";
import { listenToLeftDrag, trackPointer } from "./pointer-tracking.ts";
import { isLeftPress } from "./press-owner.ts";
import { createRotateController, type RotateController } from "./rotate-controller.ts";
import { TERRAIN_ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import {
  type Cursor,
  createDragController,
  type DragController,
  getTable,
  type Press,
  type TerrainInputOptions,
} from "./terrain-drag-controller.ts";
import { piecesLive, selectPieces } from "./terrain-store.ts";

export type TerrainInputEdge = FrameEdge & {
  /** Whether pieces are dragged or turned, or a path drawn: keys then belong to that. */
  busy(): boolean;
  /** Ends a drag or turn of pieces in progress with nothing applied; a path being drawn stays. */
  cancelChanges(): void;
  dispose(): void;
};

type Clicks = { removers: Remove[]; forget: () => void };

// req: terrain-select.click
/** A left press and release without moving, Ctrl not held, is a click: it goes to the selection. */
function listenToClicks(
  options: TerrainInputOptions,
  picker: Picker,
  turning: () => boolean,
): Clicks {
  const { canvas, terrain, store } = options;
  let pressed: Press | null = null;
  const forget = () => {
    pressed = null;
  };
  const removers = [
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
      if (!terrain.getState().mode) {
        forget();
      }
    }),
  ];
  return { removers, forget };
}

// req: terrain-label.hover, terrain-mode.exclusive
/** Publishes the piece under the pointer in terrain mode; none outside it, off the view or in a drag. */
function listenToHover(options: TerrainInputOptions, picker: Picker, busy: () => boolean) {
  const { canvas, terrain, hover, store } = options;
  const track = (point: ScreenPoint | null) => {
    const on = point !== null && piecesLive(terrain) && !busy();
    hover.set({ pieceId: on ? picker.pieceAt(point, getTable(store)) : null });
  };
  return [
    ...trackPointer(canvas, track),
    terrain.subscribe(() => {
      if (!terrain.getState().mode) {
        track(null);
      }
    }),
  ];
}

// req: terrain-drag.move, terrain-drag.cursor, online.disconnected
/** Presses on pieces start a drag, while the game can be changed; the release or Escape ends it. */
function listenToDrag(
  options: TerrainInputOptions,
  drag: DragController,
  turning: () => boolean,
): Remove[] {
  const { canvas, terrain } = options;
  return [
    ...listenToLeftDrag(
      canvas,
      drag,
      (event) =>
        isLeftPress(event, options.spaceHeld) &&
        piecesLive(terrain) &&
        !turning() &&
        options.store.canChange(),
    ),
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        drag.cancel();
      }
    }),
    terrain.subscribe(() => {
      if (!terrain.getState().mode) {
        drag.cancel();
      }
      drag.hover();
    }),
  ];
}

// req: terrain-turn.handle, online.disconnected
/**
 * A press on the rotate handle starts a turn, while the game can be changed; moves follow it, and
 * the release or Escape ends it.
 */
function listenToTurn(options: TerrainInputOptions, rotate: RotateController): Remove[] {
  const { canvas, terrain, invalidate, store } = options;
  const shift = (event: KeyboardEvent) => rotate.shift(event.shiftKey);
  return [
    listen(canvas, "pointerdown", (event) => {
      const pressed =
        isLeftPress(event, options.spaceHeld) && piecesLive(terrain) && store.canChange();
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
      if (!terrain.getState().mode) {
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

// req: terrain-select.click, terrain-label.hover, terrain-mode.exclusive, terrain-drag.move
// req: terrain-drag.cursor, terrain-turn.handle, path-draw.points, path-draw.finish, camera.drag-pan
/** The left button picks, drags and turns pieces, or draws a path, in terrain mode (design §4). */
export function attachTerrainInput(options: TerrainInputOptions): TerrainInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const rotate = createPieceRotate(options, picker, () => drag);
  const drag = createDragController(options, picker, rotate.busy);
  const drawing = listenToDrawing(options, picker);
  const busy = () => drag.busy() || rotate.busy() || options.terrain.getState().drawing !== null;
  const edgeDrag = createEdgeDragSync(drag.busy, options.edgeDrag);
  const cancelChanges = () => {
    drag.cancel();
    rotate.cancel();
    edgeDrag.sync();
  };
  // Registered first, so a press on the handle is seen as a turn by the clicks and the drag.
  const turn = listenToTurn(options, rotate);
  const clicks = listenToClicks(options, picker, rotate.busy);
  const removers = [
    ...drawing.removers,
    ...turn,
    ...clicks.removers,
    // Registered after the drag and turn start, so a press that starts one hides the label.
    ...listenToDrag(options, drag, rotate.busy),
    ...listenToHover(options, picker, busy),
    // Registered after the drag, so it sees the drag a press started or Escape cancelled.
    ...listenToEdgeDrag(options.canvas, edgeDrag),
    options.terrain.subscribe(edgeDrag.sync),
    // req: online.disconnected
    cancelWhenCannotChange(options.store, cancelChanges),
    // req: online.interrupt
    // The release that follows selects nothing either.
    cancelWhenOthersChange(options.store, [drag, rotate], () => {
      cancelChanges();
      clicks.forget();
    }),
  ];
  return {
    update() {
      drag.frame();
      rotate.frame();
      drawing.frame();
    },
    busy,
    cancelChanges,
    dispose() {
      for (const remove of removers) {
        remove();
      }
      edgeDrag.dispose();
    },
  };
}
