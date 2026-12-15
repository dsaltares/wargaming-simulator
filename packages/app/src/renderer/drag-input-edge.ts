import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Camera, type Object3D, Plane, Raycaster, type Scene, Vector2, Vector3 } from "three";
import { insideView, type ScreenPoint, type TablePoint } from "../logic/camera-input.ts";
import { type DragEvent, type DragState, IDLE_DRAG, reduceDrag } from "../logic/drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { SelectionStore } from "./selection-store.ts";
import { toThree } from "./three-mapping.ts";

export type DragInputEdge = FrameEdge & {
  /** Whether a stand is being dragged. */
  busy(): boolean;
  dispose(): void;
};

export type DragInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  store: GameStore;
  selection: SelectionStore;
  invalidate: () => void;
};

type Remove = () => void;

const STAND_PREFIX = "stand:";
const HIGHLIGHT_PREFIX = "stand-selected:";
const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), 0);

// req: drag.cursor
type Cursor = "default" | "grab" | "grabbing";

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

// req: drag.move, drag.cursor
function createPicker(canvas: HTMLCanvasElement, camera: Camera, scene: Scene) {
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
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
  press(point: ScreenPoint): boolean;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  frame(): void;
  busy(): boolean;
};

type ControllerOptions = Omit<DragInputOptions, "camera" | "selection"> & {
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

// req: drag.move, drag.cursor, camera.edge-pan
function createDragController(options: ControllerOptions): DragController {
  const { canvas, scene, store, invalidate, picker } = options;
  let state: DragState = IDLE_DRAG;
  let pointer: ScreenPoint | null = null;

  const setCursor = (cursor: Cursor) => {
    canvas.style.cursor = cursor;
  };
  const hover = () => {
    setCursor(pointer !== null && picker.standAt(pointer) !== null ? "grab" : "default");
  };
  // req: select.highlight
  // The highlight is the stand group's sibling, so it is moved along with it.
  const draw = (standId: EntityId, at: Point) => {
    const [x, , z] = toThree(at);
    for (const prefix of [STAND_PREFIX, HIGHLIGHT_PREFIX]) {
      const position = scene.getObjectByName(`${prefix}${standId}`)?.position;
      if (position !== undefined && (position.x !== x || position.z !== z)) {
        position.set(x, position.y, z);
        invalidate();
      }
    }
  };
  const follow = () => {
    const point = pointer === null ? null : picker.tableAt(pointer);
    if (state.kind === "dragging" && point !== null) {
      const next = reduceDrag(state, { type: "move", point }, store.getState()).state;
      state = next;
      if (next.kind === "dragging") {
        draw(next.standId, next.preview);
      }
    }
  };
  // req: drag.cancel
  // A cancel, or a command that fails, leaves the stand drawn at the preview: put it back.
  const end = (event: DragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    const { standId, start } = state;
    const { state: next, command } = reduceDrag(state, event, store.getState());
    state = next;
    if (command === undefined || !store.dispatch(command).ok) {
      draw(standId, start);
    }
    hover();
  };
  return {
    press(point) {
      pointer = point;
      const standId = picker.standAt(point);
      const grabbed = standId === null ? null : picker.tableAt(point);
      if (standId === null || grabbed === null) {
        return false;
      }
      state = reduceDrag(state, { type: "press", standId, point: grabbed }, store.getState()).state;
      if (state.kind !== "dragging") {
        return false;
      }
      setCursor("grabbing");
      return true;
    },
    move(point) {
      pointer = point;
      if (state.kind === "dragging") {
        follow();
      } else {
        hover();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame: follow,
    busy: () => state.kind === "dragging",
  };
}

function isDragButton(event: PointerEvent): boolean {
  return event.button === 0 && !event.ctrlKey;
}

// req: drag.move, drag.cancel, drag.empty-table, camera.orbit, select.click, select.toggle
function listenToDrag(
  canvas: HTMLCanvasElement,
  drag: DragController,
  click: ClickWatcher,
): Remove[] {
  return [
    listen(canvas, "pointerdown", (event) => {
      if (!isDragButton(event)) {
        click.forget();
        return;
      }
      const point = pointIn(canvas, event);
      click.press(point, event.shiftKey);
      if (drag.press(point) && event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    }),
    listen(canvas, "pointermove", (event) => {
      const point = viewPoint(canvas, event);
      click.move(point);
      drag.move(point);
    }),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        drag.release();
        click.release();
      }
    }),
    listen(canvas, "lostpointercapture", () => drag.release()),
    listen(canvas, "pointerleave", () => {
      click.move(null);
      drag.move(null);
    }),
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        drag.cancel();
      }
    }),
  ];
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan, select.click
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const drag = createDragController({ ...options, picker });
  const click = createClickWatcher(picker, options.selection);
  options.canvas.style.cursor = "default";
  const removers = listenToDrag(options.canvas, drag, click);
  return {
    update: drag.frame,
    busy: drag.busy,
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
