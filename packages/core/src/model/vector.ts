import type { PlanePoint } from "./geometry.ts";

export type Vector = PlanePoint;

export const ZERO = { x: 0, y: 0 } as const satisfies Vector;

export function add(p: Vector, q: Vector): Vector {
  return { x: p.x + q.x, y: p.y + q.y };
}

export function sub(p: Vector, q: Vector): Vector {
  return { x: p.x - q.x, y: p.y - q.y };
}

export function neg(p: Vector): Vector {
  return { x: -p.x, y: -p.y };
}

export function scale(p: Vector, k: number): Vector {
  return { x: p.x * k, y: p.y * k };
}

export function dot(p: Vector, q: Vector): number {
  return p.x * q.x + p.y * q.y;
}

export function cross(p: Vector, q: Vector): number {
  return p.x * q.y - p.y * q.x;
}

export function isZero(p: Vector): boolean {
  return p.x === 0 && p.y === 0;
}

export function unit(p: Vector): Vector {
  const length = Math.sqrt(dot(p, p));
  return length === 0 ? p : scale(p, 1 / length);
}
