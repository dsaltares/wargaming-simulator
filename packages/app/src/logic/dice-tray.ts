import type { Die } from "@wargaming/core/model/dice.ts";
import type { Size } from "@wargaming/core/model/geometry.ts";
import type { Vec2, Vec3 } from "./camera.ts";
import { faceSlot } from "./dice-faces.ts";
import { axisAngle, cross, IDENTITY, multiply, type Quaternion, rotate } from "./quaternion.ts";

export type TrayRect = { centre: Vec2; width: number; depth: number };
export type DiePose = { position: Vec3; rotation: Quaternion };

// req: dice.tray
export const TRAY_WIDTH = 300;
export const TRAY_DEPTH = 200;
export const TRAY_GAP = 130;
export const DIE_SIZE = 16;
export const TRAY_FLOOR = 0;
const CELL = 28;
const COLUMNS = 10;
const FIRST_COLUMN = -126;
const FIRST_ROW = 56;
const JITTER = 2;

const UP: Vec3 = { x: 0, y: 0, z: 1 };
const EAST: Vec3 = { x: 1, y: 0, z: 0 };
const RADIANS = Math.PI / 180;

// req: dice.tray
export function trayRect(table: Size): TrayRect {
  return {
    centre: { x: 0, y: -table.depth / 2 - TRAY_GAP },
    width: TRAY_WIDTH,
    depth: TRAY_DEPTH,
  };
}

// req: dice.tray
export function cellCentre(table: Size, i: number): Vec2 {
  const { centre } = trayRect(table);
  const column = i % COLUMNS;
  const row = Math.floor(i / COLUMNS);
  return { x: centre.x + FIRST_COLUMN + CELL * column, y: centre.y + FIRST_ROW - CELL * row };
}

// req: dice.tray
export function southRimOffset(i: number): number {
  return FIRST_ROW + TRAY_DEPTH / 2 - CELL * Math.floor(i / COLUMNS);
}

/** A well-mixed 32-bit hash of `i`, as a fraction in [0, 1). */
function hashFraction(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2 ** 32;
}

/** An offset of at most 2 mm, so a die stays within 2 mm of its cell centre. */
function jitter(i: number): Vec2 {
  const radius = JITTER * hashFraction(2 * i);
  const angle = 2 * Math.PI * hashFraction(2 * i + 1);
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

/** The smallest rotation that turns `normal` (a unit axis) to point up. */
function faceUp(normal: Vec3): Quaternion {
  if (normal.z > 0.5) {
    return IDENTITY;
  }
  if (normal.z < -0.5) {
    return axisAngle(EAST, Math.PI);
  }
  return axisAngle(cross(normal, UP), Math.PI / 2);
}

/** Compass bearing of a horizontal direction, in radians: 0 north, π/2 east. */
function bearing(v: Vec3): number {
  return Math.atan2(v.x, v.y);
}

/** The yaw, counter-clockwise seen from above, in radians. */
function yawOf(i: number, die: Die, tilted: Quaternion): number {
  if (die.kind === "scatter") {
    const arrow = rotate(tilted, faceSlot(die.face).up);
    return bearing(arrow) - die.heading * 0.1 * RADIANS;
  }
  return (((i * 7) % 31) - 15) * RADIANS;
}

// req: dice.tray
export function restPose(table: Size, i: number, die: Die): DiePose {
  const cell = cellCentre(table, i);
  const offset = jitter(i);
  const tilted = faceUp(faceSlot(die.face).normal);
  return {
    position: { x: cell.x + offset.x, y: cell.y + offset.y, z: TRAY_FLOOR + DIE_SIZE / 2 },
    rotation: multiply(axisAngle(UP, yawOf(i, die, tilted)), tilted),
  };
}
