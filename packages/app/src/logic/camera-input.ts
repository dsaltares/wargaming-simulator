/** The 3D view's size in CSS px. */
export type Viewport = { width: number; height: number };
/** A pan direction in view terms: +right is right on screen, +forward is toward the yaw. */
export type PanDirection = { right: number; forward: number };

/** What the player is doing to the camera, as plain data. */
export type CameraInput = {
  viewport: Viewport;
  /** Pan keys held: `KeyboardEvent.code` for WASD, `KeyboardEvent.key` for the arrows. */
  held: readonly string[];
  /** The pointer in CSS px from the view's top-left corner, or null when outside the view. */
  pointer: { x: number; y: number } | null;
  /** A reset was asked for since the last frame. */
  reset: boolean;
};

/** DOM-derived events, as plain data. */
export type CameraEvent =
  | { type: "keydown"; code: string; key: string }
  | { type: "keyup"; code: string; key: string }
  | { type: "blur" }
  | { type: "pointermove"; x: number; y: number }
  | { type: "pointerleave" }
  | { type: "resize"; width: number; height: number }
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

export function initialCameraInput(viewport: Viewport): CameraInput {
  return { viewport, held: [], pointer: null, reset: false };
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

export function reduceCameraInput(input: CameraInput, event: CameraEvent): CameraInput {
  switch (event.type) {
    case "keydown":
      return keyDown(input, event);
    case "keyup":
      return keyUp(input, event);
    case "blur":
      return { ...input, held: [] };
    case "pointermove":
      return { ...input, pointer: { x: event.x, y: event.y } };
    // req: camera.edge-pan
    case "pointerleave":
      return { ...input, pointer: null };
    case "resize":
      return { ...input, viewport: { width: event.width, height: event.height } };
    case "frame":
      return { ...input, reset: false };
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
