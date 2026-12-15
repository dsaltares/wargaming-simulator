/** The 3D view's size in CSS px. */
export type Viewport = { width: number; height: number };
/** A pan direction in view terms: +right is right on screen, +forward is toward the yaw. */
export type PanDirection = { right: number; forward: number };

/** A point in CSS px from the view's top-left corner. */
export type ScreenPoint = { x: number; y: number };
/** A point on the table plane, in mm. */
export type TablePoint = { x: number; y: number };

/** What the player is doing to the camera, as plain data. */
export type CameraInput = {
  viewport: Viewport;
  /** Pan keys held: `KeyboardEvent.code` for WASD, `KeyboardEvent.key` for the arrows. */
  held: readonly string[];
  /** The pointer in CSS px from the view's top-left corner, or null when outside the view. */
  pointer: { x: number; y: number } | null;
  /** A reset was asked for since the last frame. */
  reset: boolean;
  /** While an orbit drag is in progress: the button held and the pointer's last position. */
  orbiting: { button: number; x: number; y: number } | null;
  /** Px dragged while orbiting since the last frame (+dx right, +dy down). */
  orbit: { dx: number; dy: number };
  /** Wheel px since the last frame, and the table point under the pointer at the last event. */
  wheel: { pixels: number; hit: TablePoint | null };
};

/** DOM-derived events, as plain data. */
export type CameraEvent =
  | { type: "keydown"; code: string; key: string }
  | { type: "keyup"; code: string; key: string }
  | { type: "blur" }
  | { type: "pointermove"; x: number; y: number }
  | { type: "pointerleave" }
  /** `button` and `ctrlKey` as in `PointerEvent`. */
  | { type: "pointerdown"; button: number; ctrlKey: boolean; x: number; y: number }
  | { type: "pointerup"; button: number }
  /** `deltaMode` as in `WheelEvent`; `hit` is the table point under the pointer, if any. */
  | { type: "wheel"; deltaY: number; deltaMode: number; hit: TablePoint | null }
  | { type: "resize"; width: number; height: number }
  /** The toolbar's "Reset view" button. */
  | { type: "reset" }
  | { type: "frame" };

const FORWARD: PanDirection = { right: 0, forward: 1 };
const BACK: PanDirection = { right: 0, forward: -1 };
const LEFT: PanDirection = { right: -1, forward: 0 };
const RIGHT: PanDirection = { right: 1, forward: 0 };

// req: camera.key-layout
/** WASD by physical position, whatever the layout types there. */
const CODE_DIRECTIONS = new Map<string, PanDirection>([
  ["KeyW", FORWARD],
  ["KeyS", BACK],
  ["KeyA", LEFT],
  ["KeyD", RIGHT],
]);
// req: camera.key-layout
/** Arrows by key name. */
const KEY_DIRECTIONS = new Map<string, PanDirection>([
  ["ArrowUp", FORWARD],
  ["ArrowDown", BACK],
  ["ArrowLeft", LEFT],
  ["ArrowRight", RIGHT],
]);

// req: camera.edge-pan
export const EDGE_ZONE = 16;

// req: camera.wheel-units
export const LINE_PIXELS = 40;
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;

const NO_ORBIT = { dx: 0, dy: 0 };
const NO_WHEEL = { pixels: 0, hit: null };

export function initialCameraInput(viewport: Viewport): CameraInput {
  return {
    viewport,
    held: [],
    pointer: null,
    reset: false,
    orbiting: null,
    orbit: NO_ORBIT,
    wheel: NO_WHEEL,
  };
}

/** The held-key identifier for a key event, or null if it is not a pan key. */
function panKey(event: { code: string; key: string }): string | null {
  if (CODE_DIRECTIONS.has(event.code)) {
    return event.code;
  }
  return KEY_DIRECTIONS.has(event.key) ? event.key : null;
}

function keyDown(input: CameraInput, event: { code: string; key: string }): CameraInput {
  // req: camera.reset
  if (event.key === "Home") {
    return { ...input, reset: true };
  }
  const key = panKey(event);
  if (key === null || input.held.includes(key)) {
    return input;
  }
  return { ...input, held: [...input.held, key] };
}

function keyUp(input: CameraInput, event: { code: string; key: string }): CameraInput {
  const key = panKey(event);
  return key === null ? input : { ...input, held: input.held.filter((held) => held !== key) };
}

// req: camera.orbit
/** The right button, or the left one with Ctrl (one-button Mac mice), starts an orbit. */
function isOrbitButton(event: { button: number; ctrlKey: boolean }): boolean {
  return event.button === 2 || (event.button === 0 && event.ctrlKey);
}

// req: camera.orbit
function pointerDown(
  input: CameraInput,
  event: { button: number; ctrlKey: boolean; x: number; y: number },
): CameraInput {
  if (input.orbiting !== null || !isOrbitButton(event)) {
    return input;
  }
  return { ...input, orbiting: { button: event.button, x: event.x, y: event.y } };
}

// req: camera.edge-pan
/** Whether a screen point lies inside the view (edges included). */
export function insideView(point: ScreenPoint, viewport: Viewport): boolean {
  return point.x >= 0 && point.y >= 0 && point.x <= viewport.width && point.y <= viewport.height;
}

// req: camera.orbit, camera.edge-pan
/**
 * While the canvas holds pointer capture (an orbit or a stand drag), moves keep arriving from
 * outside the view: they still orbit, but the pointer counts as having left the view.
 */
function pointerMove(input: CameraInput, event: ScreenPoint): CameraInput {
  const point = { x: event.x, y: event.y };
  const pointer = insideView(point, input.viewport) ? point : null;
  const { orbiting, orbit } = input;
  if (orbiting === null) {
    return { ...input, pointer };
  }
  return {
    ...input,
    pointer,
    orbiting: { ...orbiting, ...point },
    orbit: { dx: orbit.dx + point.x - orbiting.x, dy: orbit.dy + point.y - orbiting.y },
  };
}

// req: camera.wheel-units
/** A wheel deltaY in px: lines count 40 px, pages the view's height. */
export function wheelPixels(deltaY: number, deltaMode: number, viewport: Viewport): number {
  if (deltaMode === DOM_DELTA_LINE) {
    return deltaY * LINE_PIXELS;
  }
  return deltaMode === DOM_DELTA_PAGE ? deltaY * viewport.height : deltaY;
}

// req: camera.zoom, camera.wheel-units
/**
 * Wheel events add up, so many small ones zoom as far as one with their summed deltaY. The sum
 * is clamped once per frame, not per event: deliberately, since it only differs when one frame
 * mixes signs at a zoom limit, and summing is what makes smooth and notched wheels agree.
 */
function wheel(
  input: CameraInput,
  event: { deltaY: number; deltaMode: number; hit: TablePoint | null },
): CameraInput {
  const pixels = wheelPixels(event.deltaY, event.deltaMode, input.viewport);
  return { ...input, wheel: { pixels: input.wheel.pixels + pixels, hit: event.hit } };
}

function pointerEvent(
  input: CameraInput,
  event: Extract<
    CameraEvent,
    { type: "pointermove" | "pointerleave" | "pointerdown" | "pointerup" }
  >,
): CameraInput {
  switch (event.type) {
    case "pointermove":
      return pointerMove(input, event);
    // req: camera.edge-pan
    case "pointerleave":
      return { ...input, pointer: null };
    case "pointerdown":
      return pointerDown(input, event);
    // req: camera.orbit
    case "pointerup":
      return input.orbiting?.button === event.button ? { ...input, orbiting: null } : input;
  }
}

export function reduceCameraInput(input: CameraInput, event: CameraEvent): CameraInput {
  switch (event.type) {
    case "keydown":
      return keyDown(input, event);
    case "keyup":
      return keyUp(input, event);
    case "blur":
      return { ...input, held: [], orbiting: null };
    case "pointermove":
    case "pointerleave":
    case "pointerdown":
    case "pointerup":
      return pointerEvent(input, event);
    case "wheel":
      return wheel(input, event);
    case "resize":
      return { ...input, viewport: { width: event.width, height: event.height } };
    // req: camera.reset
    case "reset":
      return { ...input, reset: true };
    case "frame":
      return { ...input, reset: false, orbit: NO_ORBIT, wheel: NO_WHEEL };
  }
}

function heldDirections(input: CameraInput): PanDirection[] {
  return input.held.flatMap((key) => {
    const direction = CODE_DIRECTIONS.get(key) ?? KEY_DIRECTIONS.get(key);
    return direction === undefined ? [] : [direction];
  });
}

// req: camera.edge-pan
function edgeDirections(input: CameraInput): PanDirection[] {
  const { pointer, viewport } = input;
  if (pointer === null) {
    return [];
  }
  return [
    pointer.x <= EDGE_ZONE ? LEFT : null,
    viewport.width - pointer.x <= EDGE_ZONE ? RIGHT : null,
    pointer.y <= EDGE_ZONE ? FORWARD : null,
    viewport.height - pointer.y <= EDGE_ZONE ? BACK : null,
  ].filter((direction) => direction !== null);
}

// req: camera.key-pan, camera.edge-pan
/** The unit (or zero) pan direction from held keys and edge zones together. */
export function panDirection(input: CameraInput): PanDirection {
  const sum = [...heldDirections(input), ...edgeDirections(input)].reduce(
    (total, direction) => ({
      right: total.right + direction.right,
      forward: total.forward + direction.forward,
    }),
    { right: 0, forward: 0 },
  );
  const right = Math.sign(sum.right);
  const forward = Math.sign(sum.forward);
  const length = Math.hypot(right, forward) || 1;
  return { right: right / length, forward: forward / length };
}
