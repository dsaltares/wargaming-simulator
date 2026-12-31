import type { Size } from "@wargaming/core/model/geometry.ts";
import type { Vec3 } from "./camera.ts";
import { trayRect } from "./dice-tray.ts";
import { sunDirection } from "./sun.ts";

// req: light.shadow-area
/** How high above the table shadows are drawn from, in mm. */
export const SHADOW_HEIGHT = 300;
// req: sky.ground
/** How far below the table top the ground that catches the table's shadow lies, in mm. */
export const GROUND_DEPTH = 70;
/** How far the sun stands from the table's centre, in mm: beyond any caster. */
export const SUN_DISTANCE = 10000;
/** Room for the soft edge's samples beyond the outermost caster, in mm. */
const MARGIN = 20;

/** The light's orthographic box, in the terms of Three's `OrthographicCamera`. */
export type ShadowArea = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
};

/** A point seen from the sun: across and up its view, and its distance along it. */
export type LightPoint = { x: number; y: number; depth: number };

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

function normalise(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

/** The axes of a camera at the sun looking at the table's centre, as Three's `lookAt` sets them. */
function lightAxes() {
  const back = sunDirection();
  const right = normalise({ x: back.z, y: 0, z: -back.x });
  const up = {
    x: back.y * right.z - back.z * right.y,
    y: back.z * right.x - back.x * right.z,
    z: back.x * right.y - back.y * right.x,
  };
  return { back, right, up };
}

// req: light.shadow-area
/** A point in Three's axes (y up, core's y is −z), seen from the sun. */
export function fromSun(point: Vec3): LightPoint {
  const { back, right, up } = lightAxes();
  return {
    x: dot(point, right),
    y: dot(point, up),
    depth: SUN_DISTANCE - dot(point, back),
  };
}

// req: light.shadow-area
/** The corners of the table and the dice tray, on the table and 300 mm above, in Three's axes. */
export function shadowCasterCorners(table: Size): Vec3[] {
  const tray = trayRect(table);
  const rects = [
    { x: 0, y: 0, width: table.width, depth: table.depth },
    { ...tray.centre, width: tray.width, depth: tray.depth },
  ];
  return rects.flatMap((rect) =>
    [-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sy) =>
        [0, SHADOW_HEIGHT].map((height) => ({
          x: rect.x + (sx * rect.width) / 2,
          y: height,
          z: -(rect.y + (sy * rect.depth) / 2),
        })),
      ),
    ),
  );
}

// req: light.shadow-area, sky.ground
/**
 * The light's box around the table, the tray and 300 mm of height. Its far side reaches the
 * shadow those cast on the ground 70 mm below the table top.
 */
export function shadowArea(table: Size): ShadowArea {
  const area = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity };
  let near = Infinity;
  let far = -Infinity;
  const rise = sunDirection().y;
  for (const corner of shadowCasterCorners(table)) {
    const { x, y, depth } = fromSun(corner);
    area.left = Math.min(area.left, x);
    area.right = Math.max(area.right, x);
    area.bottom = Math.min(area.bottom, y);
    area.top = Math.max(area.top, y);
    near = Math.min(near, depth);
    far = Math.max(far, depth + (corner.y + GROUND_DEPTH) / rise);
  }
  return {
    left: area.left - MARGIN,
    right: area.right + MARGIN,
    top: area.top + MARGIN,
    bottom: area.bottom - MARGIN,
    near: near - MARGIN,
    far: far + MARGIN,
  };
}
