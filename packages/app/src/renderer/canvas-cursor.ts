/** A drag pan's cursor: `grabbing` while panning, `grab` while Space is held. */
export type Grab = "grab" | "grabbing" | null;

type Cursors = { edge: string; grab: Grab };

const cursors = new WeakMap<HTMLCanvasElement, Cursors>();

function cursorsOf(canvas: HTMLCanvasElement): Cursors {
  return cursors.get(canvas) ?? { edge: canvas.style.cursor, grab: null };
}

function update(canvas: HTMLCanvasElement, next: Cursors): void {
  cursors.set(canvas, next);
  canvas.style.cursor = next.grab ?? next.edge;
}

// req: drag.cursor, terrain-drag.cursor, measure.exclusive, camera.drag-pan-cursor
/** Sets the cursor an input edge asks for; a grab shows over it until it ends. */
export function showCursor(canvas: HTMLCanvasElement, cursor: string): void {
  update(canvas, { ...cursorsOf(canvas), edge: cursor });
}

// req: camera.drag-pan-cursor
/** Shows a drag pan's cursor over the edges' cursors; with null, theirs again. */
export function showGrab(canvas: HTMLCanvasElement, grab: Grab): void {
  update(canvas, { ...cursorsOf(canvas), grab });
}
