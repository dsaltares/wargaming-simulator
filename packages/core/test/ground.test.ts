import { describe, expect, it } from "vitest";
import { groundHeight, groundNormal } from "#/model/ground.ts";
import type { TerrainPiece } from "#/model/terrain.ts";

function hill(id: string, diameter: number, height: number): TerrainPiece {
  return {
    id,
    kind: "hill",
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "area", outline: "oval", width: diameter, depth: diameter, height },
  };
}

const BIG = hill("BBBBBBBBBBBBBBBBBBBBB", 400, 40);
const SMALL = hill("SSSSSSSSSSSSSSSSSSSSS", 100, 80);
const WOOD: TerrainPiece = {
  id: "WWWWWWWWWWWWWWWWWWWWW",
  kind: "wood",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 600, depth: 600 },
};
const TOLERANCE = 0.01;

function heightsAlongY(terrain: readonly TerrainPiece[], ys: number[]): number[] {
  return ys.map((y) => groundHeight(terrain, { x: 0, y }));
}

describe("ground height", () => {
  it("[ground.height#profile] has a flat top and a straight slope", () => {
    const heights = heightsAlongY([BIG], [0, 140, 170, 200, 250]);
    [40, 40, 20, 0, 0].forEach((expected, i) => {
      expect(Math.abs((heights[i] as number) - expected)).toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it("[ground.height#stacked] takes the higher of stacked hills", () => {
    const heights = heightsAlongY([BIG, SMALL], [0, 40, 100]);
    [80, 40, 40].forEach((expected, i) => {
      expect(Math.abs((heights[i] as number) - expected)).toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it("is 0 with no hills, and ignores other areas", () => {
    expect(groundHeight([], { x: 0, y: 0 })).toBe(0);
    expect(groundHeight([WOOD], { x: 0, y: 0 })).toBe(0);
    expect(groundHeight([WOOD, BIG], { x: 0, y: 0 })).toBeCloseTo(40, 2);
    expect(groundHeight([BIG], { x: 150, y: 150 })).toBe(0);
  });

  it("gives the same height on a second read of the same piece", () => {
    const point = { x: 30, y: 175 };
    expect(groundHeight([BIG], point)).toBe(groundHeight([BIG], point));
  });
});

describe("ground normal", () => {
  it("is straight up on flat ground and on a hill top", () => {
    expect(groundNormal([], { x: 0, y: 0 })).toEqual({ x: -0, y: -0, z: 1 });
    const top = groundNormal([BIG], { x: 0, y: 0 });
    expect(top.z).toBeCloseTo(1, 9);
  });

  it("leans downhill on a slope", () => {
    const { x, y, z } = groundNormal([BIG], { x: 0, y: 170 });
    expect(x).toBeCloseTo(0, 3);
    expect(y).toBeGreaterThan(0);
    const degrees = (Math.atan2(y, z) * 180) / Math.PI;
    expect(degrees).toBeCloseTo(33.69, 1);
  });
});
