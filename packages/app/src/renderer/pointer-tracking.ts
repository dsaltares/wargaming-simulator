import type { ScreenPoint } from "#/logic/camera-input.ts";
import { listen, type Remove } from "./listen.ts";
import { viewPoint } from "./picker.ts";

/** Calls `track` with the pointer's place in the view at every pointer event; null off it. */
export function trackPointer(
  canvas: HTMLCanvasElement,
  track: (point: ScreenPoint | null) => void,
): Remove[] {
  const trackEvent = (event: PointerEvent) => track(viewPoint(canvas, event));
  return [
    listen(canvas, "pointerdown", trackEvent),
    listen(canvas, "pointermove", trackEvent),
    listen(canvas, "pointerup", trackEvent),
    listen(canvas, "pointerleave", () => track(null)),
  ];
}

type LeftDrag = {
  press(event: PointerEvent): void;
  move(point: ScreenPoint | null): void;
  release(): void;
};

/** Drives a left-button drag: a press that `starts` it, its moves, and the end of the press. */
export function listenToLeftDrag(
  canvas: HTMLCanvasElement,
  drag: LeftDrag,
  starts: (event: PointerEvent) => boolean,
): Remove[] {
  return [
    listen(canvas, "pointerdown", (event) => {
      if (starts(event)) {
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
  ];
}
