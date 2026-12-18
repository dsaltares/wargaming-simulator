import { listen, listenOnWindow, type Remove } from "./listen.ts";

/** Sends whether a drag that edge pans is in progress, once each time it changes. */
export type EdgeDragSync = {
  /** Re-reads the drag and sends it if it started or ended. */
  sync(): void;
  /** Sends the end of a drag still in progress. */
  dispose(): void;
};

// req: camera.edge-pan
export function createEdgeDragSync(
  dragging: () => boolean,
  edgeDrag: (active: boolean) => void,
): EdgeDragSync {
  let sent = false;
  const send = (active: boolean) => {
    if (active !== sent) {
      sent = active;
      edgeDrag(active);
    }
  };
  return { sync: () => send(dragging()), dispose: () => send(false) };
}

// req: camera.edge-pan
/** Syncs after every event that can start or end a drag: a press, a move, a release or Escape. */
export function listenToEdgeDrag(canvas: HTMLCanvasElement, edgeDrag: EdgeDragSync): Remove[] {
  return [
    ...(["pointerdown", "pointermove", "pointerup", "lostpointercapture"] as const).map((type) =>
      listen(canvas, type, edgeDrag.sync),
    ),
    listenOnWindow("keydown", edgeDrag.sync),
  ];
}
