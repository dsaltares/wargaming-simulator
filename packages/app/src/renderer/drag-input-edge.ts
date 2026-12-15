import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  type Camera,
  type Object3D,
  Plane,
  Raycaster,
  type Scene,
  Sphere,
  Vector2,
  Vector3,
} from "three";
import { insideView, type ScreenPoint, type TablePoint } from "../logic/camera-input.ts";
import {
  type DragEvent,
  type DragState,
  drawnPosition,
  IDLE_DRAG,
  reduceDrag,
} from "../logic/drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { createRotateController, type RotateController } from "./rotate-controller.ts";
import { HANDLE_HIT_RADIUS, ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import type { SelectionStore } from "./selection-store.ts";
import { HIGHLIGHT_PREFIX, STAND_PREFIX } from "./stand-mesh.tsx";
import { toThree } from "./three-mapping.ts";

export type DragInputEdge = FrameEdge & {
  /** Whether a stand is being dragged or turned. */
  busy(): boolean;
  /** Re-reads `enabled()`: sets the cursor and redraws the handle for it. */
  refresh(): void;
  dispose(): void;
};

export type DragInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  store: GameStore;
  selection: SelectionStore;
  invalidate: () => void;
  /** False while measure mode is on: left presses, the hover cursor and the handle are paused. */
  enabled: () => boolean;
};

type Remove = () => void;

const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), 0);

// req: drag.cursor, measure.exclusive
type Cursor = "default" | "grab" | "grabbing" | "crosshair";

function listen<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => void,
): Remove {
  target.addEventListener(type, handler);
  return () => target.removeEventListener(type, handler);
}

function listenOnWindow<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
): Remove {
  window.addEventListener(type, handler);
  return () => window.removeEventListener(type, handler);
}

function standIdOf(object: Object3D | null): EntityId | null {
  for (let node = object; node !== null; node = node.parent) {
    if (node.name.startsWith(STAND_PREFIX)) {
      return node.name.slice(STAND_PREFIX.length);
    }
  }
  return null;
}

function standObjects(scene: Scene): Object3D[] {
  return scene.children.filter((child) => child.name.startsWith(STAND_PREFIX));
}

// req: drag.move, drag.cursor, rotate.drag
function createPicker(canvas: HTMLCanvasElement, camera: Camera, scene: Scene) {
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  const handleSphere = new Sphere(new Vector3(), HANDLE_HIT_RADIUS);
  const aim = (point: ScreenPoint) => {
    const { width, height } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ndc.set((point.x / width) * 2 - 1, 1 - (point.y / height) * 2);
    raycaster.setFromCamera(ndc, camera);
  };
  return {
    standAt(point: ScreenPoint): EntityId | null {
      aim(point);
      const [first] = raycaster.intersectObjects(standObjects(scene), true);
      return standIdOf(first?.object ?? null);
    },
    handleAt(point: ScreenPoint): boolean {
      const handle = scene.getObjectByName(ROTATE_HANDLE_NAME);
      if (handle?.visible !== true) {
        return false;
      }
      aim(point);
      handle.getWorldPosition(handleSphere.center);
      return raycaster.ray.intersectsSphere(handleSphere);
    },
    tableAt(point: ScreenPoint): TablePoint | null {
      aim(point);
      const found = raycaster.ray.intersectPlane(TABLE_PLANE, hit);
      return found === null ? null : { x: found.x, y: -found.z };
    },
  };
}

function pointIn(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

// Under pointer capture, moves keep arriving from outside the view.
function viewPoint(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint | null {
  const point = pointIn(canvas, event);
  const { width, height } = canvas.getBoundingClientRect();
  return insideView(point, { width, height }) ? point : null;
}

type DragController = {
  press(point: ScreenPoint, shift: boolean): boolean;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  frame(): void;
  busy(): boolean;
  /** Sets the cursor for what is under the pointer. */
  hover(): void;
};

type ControllerOptions = Omit<DragInputOptions, "camera"> & {
  picker: Picker;
};

type Picker = ReturnType<typeof createPicker>;

type ClickWatcher = {
  press(point: ScreenPoint, shift: boolean): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  forget(): void;
};

// req: select.click, select.toggle
/** A left press and release without moving is a click: it goes to the selection. */
function createClickWatcher(picker: Picker, selection: SelectionStore): ClickWatcher {
  let pressed: { at: ScreenPoint; standId: EntityId | null; shift: boolean } | null = null;
  return {
    press(point, shift) {
      pressed = { at: point, standId: picker.standAt(point), shift };
    },
    move(point) {
      if (point === null || (pressed !== null && !samePixel(point, pressed.at))) {
        pressed = null;
      }
    },
    release() {
      if (pressed !== null) {
        const { standId, shift } = pressed;
        pressed = null;
        selection.dispatch({ type: "click", standId, shift });
      }
    },
    forget() {
      pressed = null;
    },
  };
}

function samePixel(a: ScreenPoint, b: ScreenPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

type GroupDrawer = {
  /** Draws each listed stand where the drag state puts it. */
  draw(standIds: readonly EntityId[], state: DragState): void;
};

// req: select.highlight
// The highlight is the stand group's sibling, so it is moved along with it.
function createGroupDrawer(scene: Scene, store: GameStore, invalidate: () => void): GroupDrawer {
  const place = (standId: EntityId, at: Point) => {
    const [x, , z] = toThree(at);
    for (const prefix of [STAND_PREFIX, HIGHLIGHT_PREFIX]) {
      const position = scene.getObjectByName(`${prefix}${standId}`)?.position;
      if (position !== undefined && (position.x !== x || position.z !== z)) {
        position.set(x, position.y, z);
        invalidate();
      }
    }
  };
  return {
    draw(standIds, state) {
      const listed = new Set(standIds);
      for (const stand of store.getState().stands) {
        if (listed.has(stand.id)) {
          place(stand.id, drawnPosition(state, stand));
        }
      }
    },
  };
}

// req: drag.cursor, rotate.drag, measure.exclusive
function hoverCursor(picker: Picker, pointer: ScreenPoint | null, enabled: boolean): Cursor {
  if (!enabled) {
    return "crosshair";
  }
  if (pointer === null) {
    return "default";
  }
  return picker.handleAt(pointer) || picker.standAt(pointer) !== null ? "grab" : "default";
}

// req: drag.move, drag.cursor, camera.edge-pan
function createDragController(options: ControllerOptions): DragController {
  const { canvas, scene, store, selection, invalidate, picker, enabled } = options;
  const drawer = createGroupDrawer(scene, store, invalidate);
  let state: DragState = IDLE_DRAG;
  let pointer: ScreenPoint | null = null;
  // Stepping back from a taken end can be costly: moves only mark the preview stale, and it
  // runs once per frame (and once more on release, to end where the pointer last was).
  let stale = false;

  const setCursor = (cursor: Cursor) => {
    canvas.style.cursor = cursor;
  };
  const hover = () => setCursor(hoverCursor(picker, pointer, enabled()));
  const reduce = (event: DragEvent) => {
    const result = reduceDrag(state, event, store.getState(), selection.getSelection());
    state = result.state;
    if (result.select !== undefined) {
      selection.dispatch(result.select);
    }
    return result;
  };
  // req: drag.clamp, drag.contact
  const follow = () => {
    stale = false;
    const point = pointer === null ? null : picker.tableAt(pointer);
    if (state.kind === "dragging" && point !== null) {
      reduce({ type: "move", point });
      if (state.kind === "dragging") {
        drawer.draw(state.standIds, state);
      }
    }
  };
  // req: drag.cancel
  // A cancel, or a command that fails, leaves the group drawn at the preview: put it back.
  const end = (event: DragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    if (stale) {
      follow();
    }
    const { standIds } = state;
    const { command } = reduce(event);
    if (command === undefined || !store.dispatch(command).ok) {
      drawer.draw(standIds, IDLE_DRAG);
    }
    hover();
  };
  return {
    press(point, shift) {
      pointer = point;
      const standId = picker.standAt(point);
      const grabbed = standId === null ? null : picker.tableAt(point);
      if (standId === null || grabbed === null) {
        return false;
      }
      reduce({ type: "press", standId, point: grabbed, shift });
      if (state.kind !== "dragging") {
        return false;
      }
      setCursor("grabbing");
      return true;
    },
    move(point) {
      pointer = point;
      if (state.kind !== "dragging") {
        hover();
      } else {
        stale = true;
        invalidate();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame: follow,
    busy: () => state.kind === "dragging",
    hover,
  };
}

function isDragButton(event: PointerEvent): boolean {
  return event.button === 0 && !event.ctrlKey;
}

type Gestures = {
  drag: DragController;
  rotate: RotateController;
  click: ClickWatcher;
  enabled: () => boolean;
};

// req: drag.move, drag.empty-table, camera.orbit, select.click, select.toggle, rotate.drag
// req: measure.exclusive
/** A left press goes to the rotate handle first, then to the stands, then to the selection. */
function press(canvas: HTMLCanvasElement, gestures: Gestures, event: PointerEvent) {
  const { drag, rotate, click, enabled } = gestures;
  if (!isDragButton(event) || !enabled()) {
    click.forget();
    return;
  }
  const point = pointIn(canvas, event);
  const turning = rotate.press(point);
  if (turning) {
    click.forget();
  } else {
    click.press(point, event.shiftKey);
  }
  if ((turning || drag.press(point, event.shiftKey)) && event.isTrusted) {
    // The release still arrives when it happens outside the view or the window.
    canvas.setPointerCapture(event.pointerId);
  }
}

// req: drag.move, drag.cancel, rotate.drag
function release(gestures: Gestures) {
  gestures.rotate.release();
  gestures.drag.release();
}

// req: drag.cancel, rotate.drag
function listenToKeys({ drag, rotate }: Gestures): Remove[] {
  return [
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        rotate.cancel();
        drag.cancel();
      }
      rotate.shift(event.shiftKey);
    }),
    listenOnWindow("keyup", (event) => rotate.shift(event.shiftKey)),
  ];
}

// req: drag.move, drag.cancel, drag.empty-table, camera.orbit, select.click, select.toggle
function listenToDrag(canvas: HTMLCanvasElement, gestures: Gestures): Remove[] {
  const { drag, rotate, click } = gestures;
  const move = (point: ScreenPoint | null, shift: boolean) => {
    click.move(point);
    if (rotate.busy()) {
      rotate.move(point, shift);
    } else {
      drag.move(point);
    }
  };
  return [
    listen(canvas, "pointerdown", (event) => press(canvas, gestures, event)),
    listen(canvas, "pointermove", (event) => move(viewPoint(canvas, event), event.shiftKey)),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        release(gestures);
        click.release();
      }
    }),
    listen(canvas, "lostpointercapture", () => release(gestures)),
    listen(canvas, "pointerleave", (event) => move(null, event.shiftKey)),
    ...listenToKeys(gestures),
  ];
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan, select.click
// req: rotate.handle, rotate.drag, measure.exclusive
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const { canvas, scene, selection, invalidate, enabled } = options;
  const picker = createPicker(canvas, options.camera, scene);
  const drag = createDragController({ ...options, picker });
  const rotate = createRotateController({
    ...options,
    picker,
    dragging: drag.busy,
    grabbing: () => {
      canvas.style.cursor = "grabbing";
    },
    hover: (point) => {
      canvas.style.cursor = hoverCursor(picker, point, enabled());
    },
  });
  const click = createClickWatcher(picker, selection);
  drag.hover();
  const gestures = { drag, rotate, click, enabled };
  // Pressing, releasing or selecting can show or hide the handle: draw a frame to place it.
  const removers = [
    ...listenToDrag(canvas, gestures),
    listen(canvas, "pointerdown", invalidate),
    listen(canvas, "pointerup", invalidate),
    selection.subscribe(invalidate),
  ];
  return {
    update: () => {
      drag.frame();
      rotate.frame();
    },
    busy: () => drag.busy() || rotate.busy(),
    refresh() {
      drag.hover();
      invalidate();
    },
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
