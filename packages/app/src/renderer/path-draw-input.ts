import { Line } from "three";
import { type ScreenPoint, samePixel, type TablePoint } from "#/logic/camera-input.ts";
import { showCursor } from "./canvas-cursor.ts";
import { listen, type Remove } from "./listen.ts";
import { PATH_DRAW_LIFT, PATH_DRAW_POINTER_NAME } from "./path-draw-mesh.tsx";
import { type Picker, pointIn, viewPoint } from "./picker.ts";
import { isLeftPress } from "./press-owner.ts";
import type { Cursor, TerrainInputOptions } from "./terrain-drag-controller.ts";
import { addDrawnPoint, finishDrawing } from "./terrain-store.ts";
import { toThree } from "./three-mapping.ts";

// req: path-draw.points
/** Draws the line from the path's last point to the pointer, or hides it. */
function drawPointerLine(options: TerrainInputOptions, pointer: TablePoint | null): void {
  const line = options.scene.getObjectByName(PATH_DRAW_POINTER_NAME);
  if (!(line instanceof Line)) {
    return;
  }
  const last = options.terrain.getState().drawing?.points.at(-1);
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
export function listenToDrawing(options: TerrainInputOptions, picker: Picker): DrawingInput {
  const { canvas, terrain, store, invalidate } = options;
  const drawing = () => terrain.getState().drawing !== null;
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
