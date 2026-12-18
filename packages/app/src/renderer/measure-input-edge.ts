import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import { type Anchor, clampToTable, type PieceAnchor, samePiece } from "#/logic/measure.ts";
import { showCursor } from "./canvas-cursor.ts";
import { createEdgeDragSync } from "./edge-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { listen, type Remove } from "./listen.ts";
import type { MeasureStore } from "./measure-store.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { isLeftPress } from "./press-owner.ts";

export type MeasureInputEdge = FrameEdge & { dispose(): void };

export type MeasureInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  measure: MeasureStore;
  getTable: () => { width: number; depth: number };
  invalidate: () => void;
  /** Whether Space is held: a left press then pans the view, so it measures nothing. */
  spaceHeld: () => boolean;
  /** Tells the camera a drag that edge pans started (`active`) or ended. */
  edgeDrag: (active: boolean) => void;
};

type Pointing = { point: PlanePoint; hovered: PieceAnchor | null };

// req: measure.ruler, loose.measure
/** The stand under the point, else the loose token under it, else null. */
function pieceAt(picker: Picker, point: ScreenPoint): PieceAnchor | null {
  const standId = picker.standAt(point);
  if (standId !== null) {
    return { kind: "stand", standId };
  }
  const tokenId = picker.looseAt(point);
  return tokenId === null ? null : { kind: "loose", tokenId };
}

// req: measure.ruler, measure.clamp, loose.measure
/** A press on a piece anchors on it; elsewhere on the table, on the table point; off it, nothing. */
function anchorAt(picker: Picker, options: MeasureInputOptions, point: ScreenPoint): Anchor | null {
  const piece = pieceAt(picker, point);
  if (piece !== null) {
    return piece;
  }
  const at = picker.tableAt(point);
  if (at === null) {
    return null;
  }
  const clamped = clampToTable(options.getTable(), at);
  return clamped.x === at.x && clamped.y === at.y ? { kind: "point", at } : null;
}

function samePointing(a: Pointing | null, b: Pointing): boolean {
  return (
    a !== null &&
    a.point.x === b.point.x &&
    a.point.y === b.point.y &&
    (a.hovered === b.hovered || samePiece(a.hovered, b.hovered))
  );
}

function samePixel(a: ScreenPoint, b: ScreenPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

type MeasureDrag = {
  press(event: PointerEvent): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  /** Once per frame: the free end follows the pointer, also while the camera pans. */
  follow(): void;
};

// req: measure.ruler, measure.clamp, measure.lifetime
function createMeasureDrag(options: MeasureInputOptions, picker: Picker): MeasureDrag {
  const { canvas, measure, invalidate } = options;
  let pressed: { at: ScreenPoint; moved: boolean } | null = null;
  let pointer: ScreenPoint | null = null;
  let last: Pointing | null = null;
  const dragging = () => measure.getMeasure().drag !== null;
  const follow = () => {
    const point = pointer === null || !dragging() ? null : picker.tableAt(pointer);
    if (pointer === null || point === null) {
      return;
    }
    const pointing = { point, hovered: pieceAt(picker, pointer) };
    // Only a change is dispatched: an unchanged ruler needs no new frame.
    if (!samePointing(last, pointing)) {
      last = pointing;
      measure.dispatch({ type: "move", pointer: point, hovered: pointing.hovered });
    }
  };
  return {
    press(event) {
      pointer = pointIn(canvas, event);
      pressed = { at: pointer, moved: false };
      last = null;
      measure.dispatch({ type: "press", anchor: anchorAt(picker, options, pointer) });
      if (dragging() && event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    },
    move(point) {
      pointer = point;
      if (pressed !== null && (point === null || !samePixel(point, pressed.at))) {
        pressed.moved = true;
      }
      if (dragging()) {
        invalidate();
      }
    },
    release() {
      if (pressed === null) {
        return;
      }
      follow();
      const { moved } = pressed;
      pressed = null;
      measure.dispatch({ type: "release", moved });
    },
    follow,
  };
}

// req: measure.exclusive
/** In measure mode the cursor is a crosshair; out of it, the drag edge sets it. */
function showCrosshair(canvas: HTMLCanvasElement, measure: MeasureStore): void {
  if (measure.getMeasure().tool !== null) {
    showCursor(canvas, "crosshair");
  }
}

// req: measure.ruler, measure.clamp, measure.lifetime, measure.exclusive, camera.drag-pan
/** The left button measures while measure mode is on (design §3). */
export function attachMeasureInput(options: MeasureInputOptions): MeasureInputEdge {
  const { canvas, camera, scene, measure, invalidate } = options;
  const drag = createMeasureDrag(options, createPicker(canvas, camera, scene));
  showCrosshair(canvas, measure);
  // req: camera.edge-pan
  const edgeDrag = createEdgeDragSync(() => measure.getMeasure().drag !== null, options.edgeDrag);
  const removers: Remove[] = [
    listen(canvas, "pointerdown", (event) => {
      if (isLeftPress(event, options.spaceHeld) && measure.getMeasure().tool !== null) {
        drag.press(event);
        invalidate();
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
    measure.subscribe(() => showCrosshair(canvas, measure)),
    measure.subscribe(edgeDrag.sync),
  ];
  return {
    update: drag.follow,
    dispose() {
      for (const remove of removers) {
        remove();
      }
      edgeDrag.dispose();
    },
  };
}
