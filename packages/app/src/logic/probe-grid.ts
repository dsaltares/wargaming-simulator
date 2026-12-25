import type { Size } from "@wargaming/core/model/geometry.ts";
import type { Vec3 } from "./camera.ts";
import { trayRect } from "./dice-tray.ts";

export type ProbeCounts = { x: number; y: number; z: number };
export type ProbeGrid = { centre: Vec3; size: Vec3; probes: ProbeCounts };

// req: light.bounce-update
export const MIN_CELL = 75;
export const LAYERS = 4;
export const MAX_PROBES = 3000;
const SPARE_CELLS = 2;

type Span = { min: number; max: number };

function horizontalSpans(table: Size): { x: Span; y: Span } {
  const tray = trayRect(table);
  return {
    x: {
      min: Math.min(-table.width / 2, tray.centre.x - tray.width / 2),
      max: Math.max(table.width / 2, tray.centre.x + tray.width / 2),
    },
    y: {
      min: Math.min(-table.depth / 2, tray.centre.y - tray.depth / 2),
      max: Math.max(table.depth / 2, tray.centre.y + tray.depth / 2),
    },
  };
}

function cellsAcross(span: Span, cell: number): number {
  return Math.ceil((span.max - span.min) / cell) + SPARE_CELLS;
}

function horizontalCell(x: Span, y: Span): number {
  const area = (x.max - x.min) * (y.max - y.min);
  let cell = Math.max(MIN_CELL, Math.sqrt((area * LAYERS) / MAX_PROBES));
  while (cellsAcross(x, cell) * cellsAcross(y, cell) * LAYERS > MAX_PROBES) {
    cell += 1;
  }
  return cell;
}

/**
 * The box holds the table, the tray and the tallest piece with a cell to spare on every side:
 * the pieces fill the middle two of the four layers.
 */
// req: light.bounce-update
export function probeGrid(table: Size, tallest: number): ProbeGrid {
  const { x, y } = horizontalSpans(table);
  const cell = horizontalCell(x, y);
  const layer = Math.max(MIN_CELL, tallest / 2);
  const probes = { x: cellsAcross(x, cell), y: cellsAcross(y, cell), z: LAYERS };
  return {
    centre: { x: (x.min + x.max) / 2, y: (y.min + y.max) / 2, z: layer },
    size: { x: probes.x * cell, y: probes.y * cell, z: LAYERS * layer },
    probes,
  };
}

export function probeCount(grid: ProbeGrid): number {
  return grid.probes.x * grid.probes.y * grid.probes.z;
}

// req: light.bounce-update
export function probePosition(grid: ProbeGrid, index: ProbeCounts): Vec3 {
  const along = (axis: keyof Vec3): number =>
    grid.centre[axis] -
    grid.size[axis] / 2 +
    ((index[axis] + 0.5) * grid.size[axis]) / grid.probes[axis];
  return { x: along("x"), y: along("y"), z: along("z") };
}
