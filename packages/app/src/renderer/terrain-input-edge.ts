import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import type { HoverStore } from "./hover-store.ts";
import { listen, type Remove } from "./listen.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { selectPieces, type TerrainStore } from "./terrain-store.ts";

export type TerrainInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  terrain: TerrainStore;
  hover: HoverStore;
  getTable: () => { width: number; depth: number };
};

export type TerrainInputEdge = { dispose(): void };

type Press = { at: ScreenPoint; pieceId: EntityId | null; shift: boolean };

function samePixel(a: ScreenPoint, b: ScreenPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

// req: terrain-select.click
/** A left press and release without moving, Ctrl not held, is a click: it goes to the selection. */
function listenToClicks(options: TerrainInputOptions, picker: Picker): Remove[] {
  const { canvas, terrain, getTable } = options;
  let pressed: Press | null = null;
  const forget = () => {
    pressed = null;
  };
  return [
    listen(canvas, "pointerdown", (event) => {
      if (event.button !== 0 || event.ctrlKey || !terrain.getTerrain().mode) {
        return;
      }
      const at = pointIn(canvas, event);
      pressed = { at, pieceId: picker.pieceAt(at, getTable()), shift: event.shiftKey };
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
/** Publishes the piece under the pointer in terrain mode; none outside it or off the view. */
function listenToHover(options: TerrainInputOptions, picker: Picker): Remove[] {
  const { canvas, terrain, hover, getTable } = options;
  const track = (point: ScreenPoint | null) => {
    const on = point !== null && terrain.getTerrain().mode;
    hover.setHoveredPiece(on ? picker.pieceAt(point, getTable()) : null);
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

// req: terrain-select.click, terrain-label.hover, terrain-mode.exclusive
/** The left button picks pieces while terrain mode is on (design §4). */
export function attachTerrainInput(options: TerrainInputOptions): TerrainInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const removers = [...listenToClicks(options, picker), ...listenToHover(options, picker)];
  return {
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
