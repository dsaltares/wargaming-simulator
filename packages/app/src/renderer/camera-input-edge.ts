import type { Table } from "@wargaming/core/model/game-state.ts";
import { type Camera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { initialCamera, poseFromParams, stepCamera } from "../logic/camera.ts";
import {
  type CameraEvent,
  initialCameraInput,
  reduceCameraInput,
  type ScreenPoint,
  type TablePoint,
  type Viewport,
} from "../logic/camera-input.ts";
import type { CameraStore } from "./camera-store.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { applyPose } from "./three-mapping.ts";

export type CameraInputEdge = FrameEdge & { dispose(): void };

export type CameraInputOptions = {
  /** The 3D view's canvas: pointer, wheel and context-menu events are read here. */
  canvas: HTMLCanvasElement;
  /** The Three camera the pose is written to. */
  camera: Camera;
  store: CameraStore;
  getTable: () => Table;
  /** Asks the render loop for a frame (the canvas draws on demand). */
  invalidate: () => void;
};

type Dispatch = (event: CameraEvent) => void;
type Remove = () => void;

function measure(canvas: HTMLCanvasElement): Viewport {
  const { width, height } = canvas.getBoundingClientRect();
  return { width, height };
}

function pointIn(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function listen<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => void,
  options?: AddEventListenerOptions,
): Remove {
  target.addEventListener(type, handler, options);
  return () => target.removeEventListener(type, handler, options);
}

function listenOnWindow<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
): Remove {
  window.addEventListener(type, handler);
  return () => window.removeEventListener(type, handler);
}

// req: camera.key-pan
/** Inside these, keys belong to the menu or the control (a Radix menu is `role="menu"`). */
const KEY_OWNERS = '[role="menu"], [role="menubar"], [role="listbox"], input, textarea, select';
const OPEN_MENU = '[role="menu"][data-state="open"]';

// req: camera.key-pan
/** Whether a key press belongs to an open menu or a form control rather than the camera. */
function keyBelongsElsewhere(event: KeyboardEvent): boolean {
  const target = event.target;
  if (target instanceof Element && target.closest(KEY_OWNERS) !== null) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  return document.querySelector(OPEN_MENU) !== null;
}

// req: camera.key-pan, camera.key-layout, camera.reset
function listenToKeys(dispatch: Dispatch): Remove[] {
  return [
    listenOnWindow("keydown", (event) => {
      if (!keyBelongsElsewhere(event)) {
        dispatch({ type: "keydown", code: event.code, key: event.key });
      }
    }),
    // A release always counts, so a key held while a menu opens is never stuck.
    listenOnWindow("keyup", (event) => {
      dispatch({ type: "keyup", code: event.code, key: event.key });
    }),
    listenOnWindow("blur", () => dispatch({ type: "blur" })),
  ];
}

// req: camera.orbit, camera.edge-pan
function listenToPointer(
  canvas: HTMLCanvasElement,
  dispatch: Dispatch,
  orbitButton: () => number | null,
): Remove[] {
  return [
    listen(canvas, "pointerdown", (event) => {
      const { button, ctrlKey } = event;
      dispatch({ type: "pointerdown", button, ctrlKey, ...pointIn(canvas, event) });
      if (orbitButton() !== null && event.isTrusted) {
        // The orbit keeps receiving moves and the release outside the view.
        canvas.setPointerCapture(event.pointerId);
      }
    }),
    listen(canvas, "pointermove", (event) => {
      dispatch({ type: "pointermove", ...pointIn(canvas, event) });
    }),
    listen(canvas, "pointerup", (event) => dispatch({ type: "pointerup", button: event.button })),
    listen(canvas, "lostpointercapture", () => {
      const button = orbitButton();
      if (button !== null) {
        dispatch({ type: "pointerup", button });
      }
    }),
    listen(canvas, "pointerleave", () => dispatch({ type: "pointerleave" })),
    // macOS opens it on Ctrl+click, and right-drag orbits: it never opens over the view.
    listen(canvas, "contextmenu", (event) => event.preventDefault()),
  ];
}

/** The plane z = 0 (Three's y = 0), facing up. */
const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), 0);

// req: camera.zoom
/** The table-plane point under a screen point for the camera at `store`'s pose, or null. */
function createTableHit(camera: Camera, store: CameraStore) {
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  return (point: ScreenPoint, viewport: Viewport): TablePoint | null => {
    applyPose(camera, poseFromParams(store.getParams()));
    camera.updateMatrixWorld();
    ndc.set((point.x / viewport.width) * 2 - 1, 1 - (point.y / viewport.height) * 2);
    raycaster.setFromCamera(ndc, camera);
    const found = raycaster.ray.intersectPlane(TABLE_PLANE, hit);
    return found === null ? null : { x: found.x, y: -found.z };
  };
}

// req: camera.zoom, camera.wheel-units
function listenToWheel(
  canvas: HTMLCanvasElement,
  dispatch: Dispatch,
  tableHit: (point: ScreenPoint) => TablePoint | null,
): Remove {
  // Not passive, so the page never scrolls under the view.
  return listen(
    canvas,
    "wheel",
    (event) => {
      event.preventDefault();
      const { deltaY, deltaMode } = event;
      dispatch({ type: "wheel", deltaY, deltaMode, hit: tableHit(pointIn(canvas, event)) });
    },
    { passive: false },
  );
}

function observeSize(canvas: HTMLCanvasElement, dispatch: Dispatch): Remove {
  const observer = new ResizeObserver(() => dispatch({ type: "resize", ...measure(canvas) }));
  observer.observe(canvas);
  return () => observer.disconnect();
}

// req: camera.initial, camera.key-pan, camera.edge-pan, camera.orbit, camera.zoom, camera.reset
/**
 * Connects the pure camera logic to the DOM and the Three camera (design §3). DOM events become
 * `CameraInput`; each frame `update(dt)` steps the parameters in the store and writes the pose.
 * Starts at the initial overview for the canvas's size.
 */
export function attachCameraInput(options: CameraInputOptions): CameraInputEdge {
  const { canvas, camera, store, getTable, invalidate } = options;
  let input = initialCameraInput(measure(canvas));
  const dispatch: Dispatch = (event) => {
    const next = reduceCameraInput(input, event);
    if (next !== input) {
      input = next;
      invalidate();
    }
  };
  const tableHit = createTableHit(camera, store);
  const removers = [
    ...listenToKeys(dispatch),
    ...listenToPointer(canvas, dispatch, () => input.orbiting?.button ?? null),
    listenToWheel(canvas, dispatch, (point) => tableHit(point, input.viewport)),
    observeSize(canvas, dispatch),
    // A change from outside (reset button, test bridge) needs a frame; so does one from
    // `update`, which keeps frames coming while the camera moves.
    store.subscribe(invalidate),
  ];
  store.setParams(initialCamera(getTable(), input.viewport));
  applyPose(camera, poseFromParams(store.getParams()));
  return {
    update(dt) {
      if (store.takeReset()) {
        input = reduceCameraInput(input, { type: "reset" });
      }
      const next = stepCamera(store.getParams(), input, dt, getTable());
      input = reduceCameraInput(input, { type: "frame" });
      store.setParams(next);
      applyPose(camera, poseFromParams(next));
    },
    dispose() {
      for (const remove of removers) {
        remove();
      }
    },
  };
}
