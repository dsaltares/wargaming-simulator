import { describe, expect, it } from "vitest";
import { trayRect } from "#/logic/dice-tray.ts";
import {
  LAYERS,
  MAX_PROBES,
  MIN_CELL,
  type ProbeGrid,
  probeCount,
  probeGrid,
  probePosition,
} from "#/logic/probe-grid.ts";

function box(grid: ProbeGrid) {
  const { centre, size } = grid;
  return {
    min: { x: centre.x - size.x / 2, y: centre.y - size.y / 2, z: centre.z - size.z / 2 },
    max: { x: centre.x + size.x / 2, y: centre.y + size.y / 2, z: centre.z + size.z / 2 },
    cell: { x: size.x / grid.probes.x, y: size.y / grid.probes.y, z: size.z / grid.probes.z },
  };
}

function expectToHold(table: { width: number; depth: number }, tallest: number) {
  const { min, max, cell } = box(probeGrid(table, tallest));
  const tray = trayRect(table);
  expect(min.x).toBeLessThanOrEqual(tray.centre.x - tray.width / 2 - cell.x);
  expect(max.x).toBeGreaterThanOrEqual(table.width / 2 + cell.x);
  expect(min.y).toBeLessThanOrEqual(-Math.max(table.depth, tray.depth) / 2 - cell.y);
  expect(max.y).toBeGreaterThanOrEqual(Math.max(table.depth, tray.depth) / 2 + cell.y);
  expect(min.z).toBeLessThanOrEqual(-cell.z);
  expect(max.z).toBeGreaterThanOrEqual(tallest + cell.z);
}

describe("probe grid", () => {
  it("[light.bounce-update] the largest table, 3600 × 3600 mm, stays within 3000 probes", () => {
    const grid = probeGrid({ width: 3600, depth: 3600 }, 200);
    expect(probeCount(grid)).toBeLessThanOrEqual(MAX_PROBES);
    expect(grid.probes.z).toBe(LAYERS);
    expectToHold({ width: 3600, depth: 3600 }, 200);
  });

  it("[light.bounce-update] a 6 × 4 ft table has cells of 75 mm", () => {
    const { cell } = box(probeGrid({ width: 1800, depth: 1200 }, 120));
    expect(cell.x).toBe(MIN_CELL);
    expect(cell.y).toBe(MIN_CELL);
    expect(cell.z).toBe(MIN_CELL);
    expectToHold({ width: 1800, depth: 1200 }, 120);
  });

  it("[light.bounce-update] no cell is smaller than 75 mm, and the box holds every table", () => {
    for (const [width, depth, tallest] of [
      [600, 600, 0],
      [1200, 1200, 40],
      [1800, 1200, 300],
      [2400, 1200, 500],
      [3600, 1800, 150],
      [3600, 3600, 900],
    ] as const) {
      const grid = probeGrid({ width, depth }, tallest);
      const { cell } = box(grid);
      expect(Math.min(cell.x, cell.y, cell.z)).toBeGreaterThanOrEqual(MIN_CELL);
      expect(probeCount(grid)).toBeLessThanOrEqual(MAX_PROBES);
      expectToHold({ width, depth }, tallest);
    }
  });

  it("[light.bounce-update] probes sit at the centres of their cells, half a cell inside the box", () => {
    const grid = probeGrid({ width: 1800, depth: 1200 }, 120);
    const { min, max, cell } = box(grid);
    expect(probePosition(grid, { x: 0, y: 0, z: 0 })).toEqual({
      x: min.x + cell.x / 2,
      y: min.y + cell.y / 2,
      z: min.z + cell.z / 2,
    });
    const last = { x: grid.probes.x - 1, y: grid.probes.y - 1, z: grid.probes.z - 1 };
    const far = probePosition(grid, last);
    expect(far.x).toBeCloseTo(max.x - cell.x / 2);
    expect(far.y).toBeCloseTo(max.y - cell.y / 2);
    expect(far.z).toBeCloseTo(max.z - cell.z / 2);
  });
});
