import type { Vec3 } from "./camera.ts";

/** A unit rotation quaternion, as plain data. */
export type Quaternion = { x: number; y: number; z: number; w: number };

export const IDENTITY: Quaternion = { x: 0, y: 0, z: 0, w: 1 };

export function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** The rotation by `angle` radians about `axis` (unit length), counter-clockwise seen from its tip. */
export function axisAngle(axis: Vec3, angle: number): Quaternion {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

/** `a × b`: `b` first, then `a`. */
export function multiply(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function rotate(q: Quaternion, v: Vec3): Vec3 {
  const axis = { x: q.x, y: q.y, z: q.z };
  const t = cross(axis, v);
  const doubled = { x: 2 * t.x, y: 2 * t.y, z: 2 * t.z };
  const u = cross(axis, doubled);
  return {
    x: v.x + q.w * doubled.x + u.x,
    y: v.y + q.w * doubled.y + u.y,
    z: v.z + q.w * doubled.z + u.z,
  };
}
