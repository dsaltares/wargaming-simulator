import type { Size } from "@wargaming/core/model/geometry.ts";
import {
  type CameraInput,
  type PanDirection,
  type Panning,
  panDirection,
  type TablePoint,
  type Viewport,
} from "./camera-input.ts";
import { trayRect } from "./dice-tray.ts";

/** A point on the table plane, in mm (core coordinates: x east, y north). */
export type Vec2 = { x: number; y: number };
/** A point in space, in mm: the table plane is z = 0 and z is up. */
export type Vec3 = { x: number; y: number; z: number };

// req: camera.model
/** Focus on the table plane, distance from it (mm), yaw and pitch (degrees). */
export type CameraParams = { focus: Vec2; distance: number; yaw: number; pitch: number };
/** `up` is the screen's up direction: the yaw's, tilted to stay perpendicular to the view. */
export type CameraPose = { eye: Vec3; target: Vec3; up: Vec3 };

// req: camera.model
export const FIELD_OF_VIEW = 45;
// req: camera.initial
export const INITIAL_YAW = 0;
export const INITIAL_PITCH = 20;

const RADIANS = Math.PI / 180;

/** The unit vector on the table plane the camera looks toward. */
function forwardOf(yaw: number): Vec2 {
  return { x: Math.sin(yaw * RADIANS), y: Math.cos(yaw * RADIANS) };
}

/** The unit vector on the table plane to the camera's right. */
function rightOf(yaw: number): Vec2 {
  return { x: Math.cos(yaw * RADIANS), y: -Math.sin(yaw * RADIANS) };
}

// req: camera.model
export function poseFromParams(params: CameraParams): CameraPose {
  const { focus, distance, yaw, pitch } = params;
  const forward = forwardOf(yaw);
  const sin = Math.sin(pitch * RADIANS);
  const cos = Math.cos(pitch * RADIANS);
  return {
    eye: {
      x: focus.x - forward.x * distance * sin,
      y: focus.y - forward.y * distance * sin,
      z: distance * cos,
    },
    target: { x: focus.x, y: focus.y, z: 0 },
    up: { x: forward.x * cos, y: forward.y * cos, z: sin },
  };
}

// req: camera.key-pan
/** Moves the focus along `direction` (at most unit length) at `distance` mm/s for `dt` s. */
export function pan(params: CameraParams, direction: PanDirection, dt: number): CameraParams {
  const forward = forwardOf(params.yaw);
  const right = rightOf(params.yaw);
  const step = params.distance * dt;
  return {
    ...params,
    focus: {
      x: params.focus.x + (right.x * direction.right + forward.x * direction.forward) * step,
      y: params.focus.y + (right.y * direction.right + forward.y * direction.forward) * step,
    },
  };
}

// req: camera.drag-pan
/** Moves the focus so the table point `anchor`, now seen at `hit`, is back under the pointer. */
export function grabPan(params: CameraParams, anchor: TablePoint, hit: TablePoint): CameraParams {
  return {
    ...params,
    focus: { x: params.focus.x + anchor.x - hit.x, y: params.focus.y + anchor.y - hit.y },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// req: camera.orbit
export const ORBIT_DEGREES_PER_PIXEL = 0.3;
export const MIN_PITCH = 0;
export const MAX_PITCH = 80;

// req: camera.orbit
/** Turns the view by a drag of (dx, dy) px: right turns the yaw, up tilts toward the horizon. */
export function orbit(params: CameraParams, dx: number, dy: number): CameraParams {
  const yaw = (params.yaw + dx * ORBIT_DEGREES_PER_PIXEL) % 360;
  const pitch = params.pitch - dy * ORBIT_DEGREES_PER_PIXEL;
  return {
    ...params,
    yaw: yaw < 0 ? yaw + 360 : yaw,
    pitch: clamp(pitch, MIN_PITCH, MAX_PITCH),
  };
}

// req: camera.zoom
export const MIN_DISTANCE = 100;
/** The furthest zoom, as a multiple of the table's long side. */
export const MAX_DISTANCE_SIDES = 1.5;
const ZOOM_BASE = 1.15;
const ZOOM_PIXELS = 100;

// req: camera.zoom
/** The distance factor for `pixels` of wheel: 1.15 per 100 px, so wheel events add up. */
export function zoomFactor(pixels: number): number {
  return ZOOM_BASE ** (pixels / ZOOM_PIXELS);
}

// req: camera.zoom
/**
 * Scales the distance by `factor`, within the zoom limits. With a ray hit, the whole camera
 * scales about that table point, so it stays under the pointer; with null, about the focus.
 */
export function zoomAt(
  params: CameraParams,
  factor: number,
  rayHit: Vec2 | null,
  table: Size,
): CameraParams {
  const maxDistance = MAX_DISTANCE_SIDES * Math.max(table.width, table.depth);
  const distance = clamp(params.distance * factor, MIN_DISTANCE, maxDistance);
  const scale = distance / params.distance;
  const about = rayHit ?? params.focus;
  return {
    ...params,
    distance,
    focus: {
      x: about.x + (params.focus.x - about.x) * scale,
      y: about.y + (params.focus.y - about.y) * scale,
    },
  };
}

// req: camera.pan-bounds
/** Keeps the focus over a table centred on the origin, or the strip south of it to the tray. */
export function clampFocus(params: CameraParams, table: Size): CameraParams {
  const east = table.width / 2;
  const north = table.depth / 2;
  const tray = trayRect(table);
  const south = tray.centre.y - tray.depth / 2;
  return {
    ...params,
    focus: { x: clamp(params.focus.x, -east, east), y: clamp(params.focus.y, south, north) },
  };
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** The camera's view axes: right and up on screen, and forward into the screen. */
function viewAxes(params: CameraParams): { right: Vec3; up: Vec3; ahead: Vec3 } {
  const forward = forwardOf(params.yaw);
  const sin = Math.sin(params.pitch * RADIANS);
  const cos = Math.cos(params.pitch * RADIANS);
  const right = rightOf(params.yaw);
  return {
    right: { x: right.x, y: right.y, z: 0 },
    up: { x: forward.x * cos, y: forward.y * cos, z: sin },
    ahead: { x: forward.x * sin, y: forward.y * sin, z: -cos },
  };
}

/** Whether `point` projects inside the view (and in front of the camera). */
function projectsInside(params: CameraParams, point: Vec3, viewport: Viewport, fov: number) {
  const axes = viewAxes(params);
  const offset = subtract(point, poseFromParams(params).eye);
  const depth = dot(offset, axes.ahead);
  const halfHeight = depth * Math.tan((fov / 2) * RADIANS);
  const halfWidth = (halfHeight * viewport.width) / viewport.height;
  return (
    depth > 0 &&
    Math.abs(dot(offset, axes.right)) <= halfWidth &&
    Math.abs(dot(offset, axes.up)) <= halfHeight
  );
}

/** A rectangle on the table plane, axis-aligned, in mm. */
export type Rect = { centre: Vec2; width: number; depth: number };

function rectFits(params: CameraParams, rect: Rect, viewport: Viewport, fov: number) {
  const { centre, width, depth } = rect;
  return [-1, 1].every((sx) =>
    [-1, 1].every((sy) =>
      projectsInside(
        params,
        { x: centre.x + (sx * width) / 2, y: centre.y + (sy * depth) / 2, z: 0 },
        viewport,
        fov,
      ),
    ),
  );
}

const FRAME_ITERATIONS = 60;
/** Enough to frame any table in a 1 px wide view, and a bound when nothing fits (NaN sizes). */
const MAX_DOUBLINGS = 64;

// req: camera.initial, dice.look
/**
 * The camera at the initial yaw and pitch, focused on the rectangle's centre, at the smallest
 * distance at which the whole rectangle fits the view. Total: a collapsed (0 × 0) view counts
 * as 1 px on each side, so a reset never hangs.
 */
export function frameRect(rect: Rect, viewport: Viewport, fov: number): CameraParams {
  const at = (distance: number): CameraParams => ({
    focus: rect.centre,
    distance,
    yaw: INITIAL_YAW,
    pitch: INITIAL_PITCH,
  });
  const view = { width: Math.max(1, viewport.width), height: Math.max(1, viewport.height) };
  const fits = (distance: number) => rectFits(at(distance), rect, view, fov);
  let low = 0;
  let high = Math.max(rect.width, rect.depth);
  for (let i = 0; i < MAX_DOUBLINGS && !fits(high); i++) {
    high *= 2;
  }
  for (let i = 0; i < FRAME_ITERATIONS; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return at(high);
}

// req: camera.initial, camera.reset
export function initialCamera(table: Size, viewport: Viewport): CameraParams {
  const rect = { centre: { x: 0, y: 0 }, width: table.width, depth: table.depth };
  return frameRect(rect, viewport, FIELD_OF_VIEW);
}

// req: dice.look
export function lookAtTray(table: Size, viewport: Viewport): CameraParams {
  return frameRect(trayRect(table), viewport, FIELD_OF_VIEW);
}

// req: camera.orbit, camera.zoom, camera.pan-bounds
/** Applies the orbit drag and wheel zoom gathered since the last frame. */
function turnAndZoom(params: CameraParams, input: CameraInput, table: Size): CameraParams {
  const { orbit: drag, wheel } = input;
  const turned = drag.dx === 0 && drag.dy === 0 ? params : orbit(params, drag.dx, drag.dy);
  if (wheel.pixels === 0) {
    return turned;
  }
  return clampFocus(zoomAt(turned, zoomFactor(wheel.pixels), wheel.hit, table), table);
}

// req: camera.drag-pan, camera.pan-bounds
/** Applies a drag pan's latest move; above the horizon, the view holds still. */
function dragPan(params: CameraParams, panning: Panning | null, table: Size): CameraParams {
  if (panning === null || panning.hit === null) {
    return params;
  }
  return clampFocus(grabPan(params, panning.anchor, panning.hit), table);
}

// req: camera.key-pan, camera.edge-pan, camera.drag-pan, camera.pan-bounds, camera.reset
/** The camera after `dt` seconds of `input`: the one place time enters camera logic. */
export function stepCamera(
  params: CameraParams,
  input: CameraInput,
  dt: number,
  table: Size,
): CameraParams {
  const start = input.reset ? initialCamera(table, input.viewport) : params;
  const moved = dragPan(turnAndZoom(start, input, table), input.panning, table);
  const direction = panDirection(input);
  if (direction.right === 0 && direction.forward === 0) {
    return moved;
  }
  return clampFocus(pan(moved, direction, dt), table);
}
