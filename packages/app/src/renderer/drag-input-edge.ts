import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Camera, type Object3D, Plane, Raycaster, type Scene, Vector2, Vector3 } from "three";
import { insideView, type ScreenPoint, type TablePoint } from "../logic/camera-input.ts";
import { type DragEvent, type DragState, IDLE_DRAG, reduceDrag } from "../logic/drag.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { toThree } from "./three-mapping.ts";

export type DragInputEdge = FrameEdge & { dispose(): void };

export type DragInputOptions = {
  /** The 3D view's canvas: pointer events are read here, and its cursor is set. */
  canvas: HTMLCanvasElement;
  /** The Three camera the view is drawn with (the camera edge keeps its pose current). */
  camera: Camera;
  /** The scene holding the `stand:<id>` objects. */
  scene: Scene;
  store: GameStore;
  /** Asks the render loop for a frame (the canvas draws on demand). */
  invalidate: () => void;
};

type Remove = () => void;

const STAND_PREFIX = "stand:";
/** The plane z = 0 (Three's y = 0), facing up. */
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

/** The stand an object belongs to: its own `stand:<id>` name or its nearest such ancestor's. */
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
/** Casts screen points into the scene: onto stands, and onto the table plane. */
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

/** A point inside the view, or null for one outside it (moves keep coming under capture). */
function viewPoint(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint | null {
  const point = pointIn(canvas, event);
  const { width, height } = canvas.getBoundingClientRect();
  return insideView(point, { width, height }) ? point : null;
}

type DragController = {
  /** A left press without Ctrl; returns whether it grabbed a stand. */
  press(point: ScreenPoint): boolean;
  /** The pointer moved to `point`, or out of the view (null). */
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  /** Recasts the last pointer position, for a camera that moved under it. */
  frame(): void;
};

type ControllerOptions = Omit<DragInputOptions, "camera"> & {
  picker: ReturnType<typeof createPicker>;
};

// req: drag.move, drag.cursor, camera.edge-pan
/** The drag's current value and pointer, kept in a closure; applies `reduceDrag`'s results. */
function createDragController(options: ControllerOptions): DragController {
  const { canvas, scene, store, invalidate, picker } = options;
  let state: DragState = IDLE_DRAG;
  /** The last pointer position inside the view, in CSS px. */
  let pointer: ScreenPoint | null = null;

  const setCursor = (cursor: Cursor) => {
    canvas.style.cursor = cursor;
  };
  const hover = () => {
    setCursor(pointer !== null && picker.standAt(pointer) !== null ? "grab" : "default");
  };
  /** Draws the stand at `at`; asks for a frame only when that moved it. */
  const draw = (standId: EntityId, at: Point) => {
    const position = scene.getObjectByName(`${STAND_PREFIX}${standId}`)?.position;
    const [x, y, z] = toThree(at);
    if (position !== undefined && (position.x !== x || position.z !== z)) {
      position.set(x, y, z);
      invalidate();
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
  /** Ends the drag; unless a command moved the stand, it is drawn back where it started. */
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
  };
}

/** A left press without Ctrl: right presses and Ctrl+left orbit the camera instead. */
function isDragButton(event: PointerEvent): boolean {
  return event.button === 0 && !event.ctrlKey;
}

// req: drag.move, drag.cancel, drag.empty-table, camera.orbit
function listenToDrag(canvas: HTMLCanvasElement, drag: DragController): Remove[] {
  return [
    listen(canvas, "pointerdown", (event) => {
      if (isDragButton(event) && drag.press(pointIn(canvas, event)) && event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    }),
    listen(canvas, "pointermove", (event) => drag.move(viewPoint(canvas, event))),
    listen(canvas, "pointerup", (event) => {
      if (event.button === 0) {
        drag.release();
      }
    }),
    listen(canvas, "lostpointercapture", () => drag.release()),
    listen(canvas, "pointerleave", () => drag.move(null)),
    listenOnWindow("keydown", (event) => {
      if (event.key === "Escape") {
        drag.cancel();
      }
    }),
  ];
}

// req: drag.move, drag.cursor, drag.empty-table, camera.orbit, camera.edge-pan
/**
 * Connects the pure drag logic to the DOM, the Three scene and the game store (design §3). A
 * left press without Ctrl on a stand starts a drag; right presses and Ctrl+left are the
 * camera's (they orbit), and a press on empty table does nothing. The preview is written
 * straight into the stand's Three object, and the release dispatches the one `stand.move`
 * command `reduceDrag` returns. Each frame `update` recasts the last pointer position, so the
 * dragged stand stays under it while the camera edge-pans. Escape cancels.
 */
export function attachDragInput(options: DragInputOptions): DragInputEdge {
  const picker = createPicker(options.canvas, options.camera, options.scene);
  const drag = createDragController({ ...options, picker });
  options.canvas.style.cursor = "default";
  const removers = listenToDrag(options.canvas, drag);
  return {
    update: drag.frame,
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
