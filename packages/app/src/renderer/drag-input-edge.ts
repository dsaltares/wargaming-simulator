import type { ScreenPoint } from "#/logic/camera-input.ts";
import { IDLE_DRAG } from "#/logic/drag.ts";
import { type BoxController, createBoxController } from "./box-controller.ts";
import { showCursor } from "./canvas-cursor.ts";
import { type ClickWatcher, createClickWatcher } from "./click-watcher.ts";
import {
  createDragController,
  type DragController,
  type DragInputOptions,
  type DragKeys,
  hoverCursor,
  type Modifiers,
  overPiece,
} from "./drag-controller.ts";
import { createEdgeDragSync, listenToEdgeDrag } from "./edge-drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { listen, listenOnWindow, type Remove } from "./listen.ts";
import { createLooseDragController, type LooseDragController } from "./loose-drag-controller.ts";
import { packOf } from "./pack-hooks.ts";
import { createPicker, type Picker, pointIn, viewPoint } from "./picker.ts";
import { trackPointer } from "./pointer-tracking.ts";
import { isLeftPress } from "./press-owner.ts";
import { createRotateController, type RotateController, standTurns } from "./rotate-controller.ts";
import { ROTATE_HANDLE_NAME, WHEEL_HANDLE_NAMES } from "./rotate-handle.tsx";
import { wheelTurns } from "./wheel-turns.ts";

export type DragInputEdge = FrameEdge & {
  /** Whether a stand is being dragged or turned, or a selection box has moved. */
  busy(): boolean;
  /** Re-reads `enabled()`: sets the cursor and redraws the handle for it. */
  refresh(): void;
  dispose(): void;
};

type Gestures = {
  drag: DragController;
  loose: LooseDragController;
  rotate: RotateController;
  wheel: RotateController;
  box: BoxController;
  click: ClickWatcher;
  enabled: () => boolean;
  spaceHeld: () => boolean;
  /** Whether the game's pack has formations, read at each press: Alt picks stands only then. */
  formations: () => boolean;
};

// req: drag.move, drag.alt, drag.empty-table, camera.orbit, select.click, select.toggle
// req: rotate.drag, wheel.swing, select.box, loose.drag
/**
 * The gesture a left press starts: a turn, a wheel, a stand drag, a token drag or a selection box;
 * whether it did.
 */
function startGesture(
  gestures: Gestures,
  picker: Picker,
  point: ScreenPoint,
  modifiers: Modifiers,
): boolean {
  const { drag, loose, rotate, wheel, box } = gestures;
  if (rotate.press(point) || wheel.press(point) || drag.press(point, modifiers)) {
    return true;
  }
  if (loose.press(point, modifiers.shift)) {
    return true;
  }
  return !overPiece(picker, point) && box.press(point, modifiers);
}

// req: drag.move, drag.alt, drag.empty-table, camera.orbit, select.click, select.toggle
// req: rotate.drag, wheel.swing, select.box
// req: measure.exclusive, pack.alt
/** A left press goes to the handles first, then to the stands, then to the selection. */
export function press(
  canvas: HTMLCanvasElement,
  gestures: Gestures,
  picker: Picker,
  event: PointerEvent,
) {
  const { rotate, wheel, click, enabled, spaceHeld, formations } = gestures;
  if (!isLeftPress(event, spaceHeld) || !enabled()) {
    click.forget();
    return;
  }
  const point = pointIn(canvas, event);
  const modifiers = { shift: event.shiftKey, alt: event.altKey && formations() };
  const started = startGesture(gestures, picker, point, modifiers);
  if (rotate.busy() || wheel.busy()) {
    click.forget();
  } else {
    click.press(point, modifiers);
  }
  if (started && event.isTrusted) {
    // The release still arrives when it happens outside the view or the window.
    canvas.setPointerCapture(event.pointerId);
  }
}

// req: drag.move, drag.cancel, rotate.drag, wheel.release, select.box, loose.drag, drag.cursor
export function release(gestures: Gestures) {
  gestures.rotate.release();
  gestures.wheel.release();
  gestures.drag.release();
  if (gestures.loose.busy()) {
    gestures.loose.release();
    gestures.drag.hover();
  }
  if (gestures.box.active()) {
    gestures.box.release();
    gestures.drag.hover();
  }
}

// req: drag.cancel, drag.straight, rotate.drag, wheel.swing, wheel.release, select.box
// req: snap.skip, loose.drag
function listenToKeys({ drag, loose, rotate, wheel, box }: Gestures): Remove[] {
  const keys = (event: KeyboardEvent) => {
    rotate.shift(event.shiftKey);
    wheel.shift(event.shiftKey);
    drag.keys(dragKeys(event));
  };
  return [
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        rotate.cancel();
        wheel.cancel();
        drag.cancel();
        if (loose.busy()) {
          loose.cancel();
          drag.hover();
        }
        if (box.active()) {
          box.cancel();
          drag.hover();
        }
      }
      keys(event);
    }),
    listenOnWindow("keyup", keys),
  ];
}

// req: drag.straight, snap.skip
function dragKeys(event: PointerEvent | KeyboardEvent): DragKeys {
  return { shift: event.shiftKey, snapKeys: event.ctrlKey || event.metaKey };
}

// req: select.click
// Windows Firefox opens its menu bar when a lone Alt is released: not while Alt picks a stand.
function listenToAltRelease(canvas: HTMLCanvasElement): Remove[] {
  let over = false;
  const enter = () => {
    over = true;
  };
  return [
    listen(canvas, "pointerenter", enter),
    listen(canvas, "pointermove", enter),
    listen(canvas, "pointerleave", () => {
      over = false;
    }),
    listenOnWindow("keyup", (event) => {
      if (over && event.key === "Alt") {
        event.preventDefault();
      }
    }),
  ];
}

// req: drag.move, drag.cancel, drag.empty-table, camera.orbit, select.click, select.toggle
// req: select.box, wheel.swing, loose.drag
function listenToDrag(canvas: HTMLCanvasElement, gestures: Gestures, picker: Picker): Remove[] {
  const { drag, loose, rotate, wheel, click, box } = gestures;
  const move = (point: ScreenPoint | null, event: PointerEvent) => {
    click.move(point);
    box.move(point);
    if (rotate.busy()) {
      rotate.move(point, event.shiftKey);
    } else if (wheel.busy()) {
      wheel.move(point, event.shiftKey);
    } else {
      loose.move(point);
      drag.move(point, dragKeys(event));
    }
  };
  return [
    listen(canvas, "pointerdown", (event) => press(canvas, gestures, picker, event)),
    listen(canvas, "pointermove", (event) => move(viewPoint(canvas, event), event)),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        release(gestures);
        click.release();
      }
    }),
    listen(canvas, "lostpointercapture", () => release(gestures)),
    listen(canvas, "pointerleave", (event) => move(null, event)),
    ...listenToKeys(gestures),
  ];
}

// req: unit.label, loose.select
/**
 * Publishes the stand under the pointer, else the loose token there: none over empty table or
 * while a drag or turn is on.
 */
function listenToHover(
  canvas: HTMLCanvasElement,
  picker: Picker,
  hover: HoverStore,
  busy: () => boolean,
): Remove[] {
  const track = (point: ScreenPoint | null) => {
    const at = busy() ? null : point;
    const standId = at === null ? null : picker.standAt(at);
    const looseId = at === null || standId !== null ? null : picker.looseAt(at);
    hover.set({ standId, looseId });
  };
  return trackPointer(canvas, track);
}

// req: drag.cursor, rotate.drag, wheel.swing
/** What the rotate and wheel controllers share: the cursor they show while grabbing or hovering. */
function turningOptions(options: DragInputOptions, picker: Picker, box: BoxController) {
  const { canvas, enabled } = options;
  return {
    ...options,
    picker,
    grabbing: () => {
      showCursor(canvas, "grabbing");
    },
    hover: (point: ScreenPoint | null) => {
      if (enabled()) {
        showCursor(canvas, hoverCursor(picker, point, { boxing: box.active() }));
      }
    },
  };
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan, select.click
// req: rotate.handle, rotate.drag, measure.exclusive, unit.label, select.box, wheel.handles
// req: wheel.swing, wheel.snap, wheel.release, camera.drag-pan, loose.drag
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const { canvas, scene, selection, hover, invalidate, enabled, spaceHeld } = options;
  const picker = createPicker(canvas, options.camera, scene);
  const box = createBoxController({ ...options, picker, element: options.selectionBox });
  const loose = createLooseDragController({ ...options, picker });
  const drag = createDragController({
    ...options,
    picker,
    boxing: box.active,
    looseDragging: loose.busy,
  });
  const turning = turningOptions(options, picker, box);
  const dragging = () => drag.busy() || loose.busy() || box.busy();
  // req: rotate.handle
  // A wheel in progress hides the rotate handle; `wheel` is only read once a frame is drawn.
  const rotate: RotateController = createRotateController({
    ...turning,
    handleNames: [ROTATE_HANDLE_NAME],
    subject: standTurns({ ...options, dragging: (): boolean => dragging() || wheel.busy() }),
  });
  // req: wheel.handles, wheel.swing
  const wheel: RotateController = createRotateController({
    ...turning,
    handleNames: WHEEL_HANDLE_NAMES,
    subject: wheelTurns({ ...options, busy: () => dragging() || rotate.busy() }),
  });
  const click = createClickWatcher(picker, options.store, selection);
  drag.hover();
  const formations = () => packOf(options.store).formations;
  const gestures = { drag, loose, rotate, wheel, box, click, enabled, spaceHeld, formations };
  const busy = () => dragging() || rotate.busy() || wheel.busy();
  const edgeDrag = createEdgeDragSync(dragging, options.edgeDrag);
  // Pressing, releasing or selecting can show or hide the handle: draw a frame to place it.
  const removers = [
    ...listenToDrag(canvas, gestures, picker),
    ...listenToAltRelease(canvas),
    // Registered after the gestures, so a press that starts a drag or turn already counts as busy.
    ...listenToHover(canvas, picker, hover, busy),
    hover.subscribe(() => invalidate()),
    listen(canvas, "pointerdown", invalidate),
    listen(canvas, "pointerup", invalidate),
    selection.subscribe(() => invalidate()),
    // Registered after the gestures, so it sees the drag a press started or Escape cancelled.
    ...listenToEdgeDrag(canvas, edgeDrag),
  ];
  return {
    update: () => {
      drag.frame();
      loose.frame();
      rotate.frame();
      wheel.frame();
      box.frame();
    },
    busy,
    refresh() {
      drag.hover();
      invalidate();
    },
    dispose() {
      for (const remove of removers) {
        remove();
      }
      edgeDrag.dispose();
      options.dragStore.setDrag(IDLE_DRAG);
      options.dragStore.setWheel(null);
      options.dragStore.setLoose([]);
      box.dispose();
    },
  };
}
