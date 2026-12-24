import type { Table } from "@wargaming/core/model/game-state.ts";
import { type Camera, Plane, Raycaster, Vector2, Vector3 } from "three";
import {
  type Inset,
  initialCamera,
  lookAtTray,
  poseFromParams,
  stepCamera,
} from "#/logic/camera.ts";
import {
  type CameraEvent,
  initialCameraInput,
  reduceCameraInput,
  type ScreenPoint,
  type TablePoint,
  type Viewport,
} from "#/logic/camera-input.ts";
import type { CameraStore } from "./camera-store.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { keyBelongsElsewhere } from "./key-owners.ts";
import { applyPose } from "./three-mapping.ts";

export type CameraInputEdge = FrameEdge & {
  /** A drag that edge pans started (`active`) or ended: only then the edges pan. */
  edgeDrag(active: boolean): void;
  dispose(): void;
};

export type CameraInputOptions = {
  /** The 3D view's canvas: pointer, wheel and context-menu events are read here. */
  canvas: HTMLCanvasElement;
  /** The Three camera the pose is written to. */
  camera: Camera;
  store: CameraStore;
  getTable: () => Table;
  /** Asks the render loop for a frame (the canvas draws on demand). */
  invalidate: () => void;
  /** The pixels the open panels cover on the view's right. */
  getInset: () => Inset;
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

function listenOnDocument<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
): Remove {
  document.addEventListener(type, handler);
  return () => document.removeEventListener(type, handler);
}

function listenOnWindow<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
): Remove {
  window.addEventListener(type, handler);
  return () => window.removeEventListener(type, handler);
}

/** What the key listeners read of the input: whether Space grabs, and whether it is held. */
type KeyView = { pointerOver: () => boolean; spaceHeld: () => boolean };

// req: camera.drag-pan-cursor
/** Over the view, Space grabs the table: it never presses a focused button or scrolls. */
function claimSpace(event: KeyboardEvent, owned: boolean): void {
  if (event.code === "Space" && owned) {
    event.preventDefault();
  }
}

// req: camera.key-pan, camera.key-layout, camera.reset, camera.drag-pan, camera.drag-pan-cursor
function listenToKeys(dispatch: Dispatch, view: KeyView): Remove[] {
  return [
    listenOnWindow("keydown", (event) => {
      if (!keyBelongsElsewhere(event)) {
        claimSpace(event, view.pointerOver() || view.spaceHeld());
        dispatch({ type: "keydown", code: event.code, key: event.key });
      }
    }),
    // A release always counts, so a key held while a menu opens is never stuck.
    listenOnWindow("keyup", (event) => {
      claimSpace(event, view.spaceHeld());
      dispatch({ type: "keyup", code: event.code, key: event.key });
    }),
    listenOnWindow("blur", () => dispatch({ type: "blur" })),
    listenOnDocument("visibilitychange", () => dispatch({ type: "blur" })),
  ];
}

const MIDDLE_BUTTON = 1;

// req: camera.drag-pan
/** A middle press never starts the browser's autoscroll, nor its click a paste or a new tab. */
function claimMiddleButton(event: MouseEvent): void {
  if (event.button === MIDDLE_BUTTON) {
    event.preventDefault();
  }
}

// req: camera.orbit, camera.edge-pan, camera.drag-pan
function listenToPointer(
  canvas: HTMLCanvasElement,
  dispatch: Dispatch,
  tableHit: (point: ScreenPoint) => TablePoint | null,
  heldButton: () => number | null,
): Remove[] {
  const at = (event: MouseEvent) => {
    const point = pointIn(canvas, event);
    return { ...point, hit: tableHit(point) };
  };
  return [
    listen(canvas, "pointerdown", (event) => {
      claimMiddleButton(event);
      const { button, ctrlKey } = event;
      dispatch({ type: "pointerdown", button, ctrlKey, ...at(event) });
      if (heldButton() !== null && event.isTrusted) {
        // The orbit or pan keeps receiving moves and the release outside the view.
        canvas.setPointerCapture(event.pointerId);
      }
    }),
    listen(canvas, "pointermove", (event) => dispatch({ type: "pointermove", ...at(event) })),
    listen(canvas, "pointerup", (event) => dispatch({ type: "pointerup", button: event.button })),
    listen(canvas, "lostpointercapture", () => {
      const button = heldButton();
      if (button !== null) {
        dispatch({ type: "pointerup", button });
      }
    }),
    listen(canvas, "pointerleave", () => dispatch({ type: "pointerleave" })),
    listen(canvas, "auxclick", claimMiddleButton),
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
// req: dice.look, camera.drag-pan
/**
 * Connects the pure camera logic to the DOM and the Three camera (design §3). DOM events become
 * `CameraInput`; each frame `update(dt)` steps the parameters in the store and writes the pose.
 * Starts at the initial overview for the canvas's size.
 */
export function attachCameraInput(options: CameraInputOptions): CameraInputEdge {
  const { canvas, camera, store, getTable, invalidate, getInset } = options;
  let input = initialCameraInput(measure(canvas));
  const dispatch: Dispatch = (event) => {
    const next = reduceCameraInput(input, event);
    if (next !== input) {
      input = next;
      store.setGrab({ spaceHeld: input.spaceHeld, panning: input.panning !== null });
      invalidate();
    }
  };
  const tableHit = createTableHit(camera, store);
  const hitInView = (point: ScreenPoint) => tableHit(point, input.viewport);
  const removers = [
    ...listenToKeys(dispatch, {
      pointerOver: () => input.pointer !== null,
      spaceHeld: () => input.spaceHeld,
    }),
    ...listenToPointer(
      canvas,
      dispatch,
      hitInView,
      () => input.orbiting?.button ?? input.panning?.button ?? null,
    ),
    listenToWheel(canvas, dispatch, hitInView),
    observeSize(canvas, dispatch),
    // A change from outside (reset button, test bridge) needs a frame; so does one from
    // `update`, which keeps frames coming while the camera moves.
    store.subscribe(() => invalidate()),
  ];
  store.setParams(initialCamera(getTable(), input.viewport));
  applyPose(camera, poseFromParams(store.getParams()));
  return {
    update(dt) {
      const jump = store.takeJump();
      if (jump === "overview") {
        input = reduceCameraInput(input, { type: "reset" });
      } else if (jump === "tray") {
        store.setParams(lookAtTray(getTable(), input.viewport, getInset()));
      }
      const next = stepCamera(store.getParams(), input, dt, getTable());
      input = reduceCameraInput(input, { type: "frame" });
      store.setParams(next);
      applyPose(camera, poseFromParams(next));
    },
    // req: camera.edge-pan
    edgeDrag: (active) => dispatch({ type: "edge-drag", active }),
    dispose() {
      for (const remove of removers) {
        remove();
      }
      store.setGrab({ spaceHeld: false, panning: false });
    },
  };
}
