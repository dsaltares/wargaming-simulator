import type { Base } from "./base.ts";
import type { Stand, Table } from "./game-state.ts";
import type { Point } from "./geometry.ts";
import { cosF, sinF } from "./trig.ts";

// req: state.integers
/** Rounds a computed length to whole millimetres with Math.round (halves toward +∞), never -0. */
export function roundMm(value: number): number {
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

// req: state.integers
/** Rounds a computed position to 0.1 mm as Math.round(v × 10) / 10 (halves toward +∞), never -0. */
export function roundPosition(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

export type OnTableLimits = { minX: number; maxX: number; minY: number; maxY: number };

// req: state.on-table
/** The whole-millimetre range of centres at which the base, turned to `facing`, lies on the table. */
export function onTableLimits(table: Table, base: Base, facing: number): OnTableLimits {
  const { ex, ey } = baseHalfExtents(base, facing);
  return {
    minX: roundMm(-table.width / 2 + ex),
    maxX: roundMm(table.width / 2 - ex),
    minY: roundMm(-table.depth / 2 + ey),
    maxY: roundMm(table.depth / 2 - ey),
  };
}

// req: state.on-table
/** Whether the stand's centre lies within its on-table limits at its facing. */
export function isOnTable(table: Table, stand: Stand): boolean {
  const { x, y } = stand.position;
  const limits = onTableLimits(table, stand.base, stand.facing);
  return x >= limits.minX && x <= limits.maxX && y >= limits.minY && y <= limits.maxY;
}

// req: state.move-stand
/**
 * The position nearest to `point`, per axis, at which the stand's whole base lies on the table
 * at its facing. The one clamping function: the stand.move command and the drag preview use it.
 */
export function clampStandPosition(table: Table, stand: Stand, point: Point): Point {
  const limits = onTableLimits(table, stand.base, stand.facing);
  return {
    x: roundPosition(Math.min(Math.max(point.x, limits.minX), limits.maxX)),
    y: roundPosition(Math.min(Math.max(point.y, limits.minY), limits.maxY)),
  };
}

// req: state.on-table
/** Half the width (ex) and depth (ey) of the turned footprint's axis-aligned bounding box. */
export function baseHalfExtents(base: Base, facing: number): { ex: number; ey: number } {
  const cos = cosF(facing);
  const sin = sinF(facing);
  switch (base.shape) {
    case "rect": {
      const u = base.width / 2;
      const v = base.depth / 2;
      return {
        ex: u * Math.abs(cos) + v * Math.abs(sin),
        ey: u * Math.abs(sin) + v * Math.abs(cos),
      };
    }
    case "round":
      return { ex: base.diameter / 2, ey: base.diameter / 2 };
    case "oval": {
      const a = base.width / 2;
      const b = base.depth / 2;
      return {
        ex: Math.sqrt(a * cos * (a * cos) + b * sin * (b * sin)),
        ey: Math.sqrt(a * sin * (a * sin) + b * cos * (b * cos)),
      };
    }
  }
}
