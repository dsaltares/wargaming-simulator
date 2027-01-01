import type { ScreenPoint } from "#/logic/camera-input.ts";
import { IDLE_DRAG } from "#/logic/drag.ts";
import { type BoxController, createBoxController } from "./box-controller.ts";
import { cancelWhenCannotChange } from "./cannot-change.ts";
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
import { cancelWhenOthersChange } from "./others-changes.ts";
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
  /** Ends every drag and turn in progress with nothing applied; a selection box goes on. */
  cancelChanges(): void;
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
  /** Whether the game can be changed now: drags and turns start only then. */
  canChange: () => boolean;
  spaceHeld: () => boolean;
  /** Whether the game's pack has formations, read at each press: Alt picks stands only then. */
  formations: () => boolean;
};

// req: drag.move, drag.alt, drag.empty-table, camera.orbit, select.click, select.toggle
// req: rotate.drag, wheel.swing, select.box, loose.drag, online.disconnected
/**
 * The gesture a left press starts: a turn, a wheel, a stand drag, a token drag or a selection box;
 * whether it did. While the game can't be changed only a selection box starts.
 */
function startGesture(
  gestures: Gestures,
  picker: Picker,
  point: ScreenPoint,
  modifiers: Modifiers,
): boolean {
  return (
    (gestures.canChange() && startChange(gestures, point, modifiers)) ||
    (!overPiece(picker, point) && gestures.box.press(point, modifiers))
  );
}

function startChange(
  { drag, loose, rotate, wheel }: Gestures,
  point: ScreenPoint,
  modifiers: Modifiers,
): boolean {
  return (
    rotate.press(point) ||
    wheel.press(point) ||
    drag.press(point, modifiers) ||
    loose.press(point, modifiers.shift)
  );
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

// req: drag.cancel, online.disconnected
/** Ends the drags and turns in progress as Escape does: nothing is applied. */
function cancelChanges({ drag, loose, rotate, wheel }: Gestures): void {
  rotate.cancel();
  wheel.cancel();
  drag.cancel();
  if (loose.busy()) {
    loose.cancel();
    drag.hover();
  }
}

// req: drag.cancel, drag.straight, rotate.drag, wheel.swing, wheel.release, select.box
// req: snap.skip, loose.drag
function listenToKeys(gestures: Gestures): Remove[] {
  const { drag, rotate, wheel, box } = gestures;
  const keys = (event: KeyboardEvent) => {
    rotate.shift(event.shiftKey);
    wheel.shift(event.shiftKey);
    drag.keys(dragKeys(event));
  };
  return [
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        cancelChanges(gestures);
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

// req: drag.move, drag.cursor, rotate.handle, rotate.drag, wheel.handles, wheel.swing, select.box
// req: select.click, loose.drag, online.disconnected
/** The controllers of the left button's gestures, and what they read at each press. */
function createGestures(options: DragInputOptions, picker: Picker): Gestures {
  const { selection, enabled, spaceHeld } = options;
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
  return {
    drag,
    loose,
    rotate,
    wheel,
    box,
    click: createClickWatcher(picker, options.store, selection),
    enabled,
    canChange: () => options.store.canChange(),
    spaceHeld,
    formations: () => packOf(options.store).formations,
  };
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan, select.click
// req: rotate.handle, rotate.drag, measure.exclusive, unit.label, select.box, wheel.handles
// req: wheel.swing, wheel.snap, wheel.release, camera.drag-pan, loose.drag
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const { canvas, scene, selection, hover, invalidate } = options;
  const picker = createPicker(canvas, options.camera, scene);
  const gestures = createGestures(options, picker);
  const { drag, loose, rotate, wheel, box } = gestures;
  const dragging = () => drag.busy() || loose.busy() || box.busy();
  drag.hover();
  const busy = () => dragging() || rotate.busy() || wheel.busy();
  const edgeDrag = createEdgeDragSync(dragging, options.edgeDrag);
  const cancelAll = () => {
    cancelChanges(gestures);
    edgeDrag.sync();
  };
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
    // req: online.disconnected
    cancelWhenCannotChange(options.store, cancelAll),
    // req: online.interrupt
    // The release that follows selects nothing either.
    cancelWhenOthersChange(options.store, [drag, loose, rotate, wheel], () => {
      cancelAll();
      gestures.click.forget();
    }),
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
    cancelChanges: cancelAll,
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
