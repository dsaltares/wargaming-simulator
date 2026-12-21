import type { TablePoint } from "#/logic/camera-input.ts";
import { type Picker, pointIn } from "./picker.ts";

export type PointerPoint = {
  /** The table point under the pointer while it is over the 3D view, else null. */
  tableAt(): TablePoint | null;
  dispose(): void;
};

// req: clip.place
/** Keeps the last pointer position over the canvas, forgotten when the pointer leaves it. */
export function attachPointerPoint(
  canvas: HTMLCanvasElement,
  picker: Pick<Picker, "tableAt">,
): PointerPoint {
  let last: PointerEvent | null = null;
  const onMove = (event: PointerEvent) => {
    last = event;
  };
  const onLeave = () => {
    last = null;
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  return {
    tableAt: () => (last === null ? null : picker.tableAt(pointIn(canvas, last))),
    dispose() {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    },
  };
}
