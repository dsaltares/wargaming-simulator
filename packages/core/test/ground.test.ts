import { describe, expect, it } from "vitest";
import { groundHeight, groundNormal, hillCrest } from "#/model/ground.ts";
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

function edgeHill(facing: number): TerrainPiece {
  return {
    id: "EEEEEEEEEEEEEEEEEEEEE",
    kind: "hill",
    position: { x: 0, y: 0 },
    facing,
    size: { type: "area", outline: "half-oval", width: 400, depth: 200, height: 40 },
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

  it("[ground.height#flat-side] is at full height up to a half oval's flat side, and 0 past it", () => {
    const heights = heightsAlongY([edgeHill(0)], [-99, 40, 75, -101]);
    [40, 40, 20, 0].forEach((expected, i) => {
      expect(Math.abs((heights[i] as number) - expected)).toBeLessThanOrEqual(0.1);
    });
  });

  it.each([900, 300])(
    "[ground.height#flat-side] is at full height along the flat side at facing %i",
    (facing) => {
      const piece = edgeHill(facing);
      const inward = {
        x: Math.sin((facing * Math.PI) / 1800),
        y: Math.cos((facing * Math.PI) / 1800),
      };
      const at = (along: number, depth: number) => ({
        x: along * inward.y + (depth - 100) * inward.x,
        y: -along * inward.x + (depth - 100) * inward.y,
      });
      expect(groundHeight([piece], at(0, 1))).toBeCloseTo(40, 6);
      expect(groundHeight([piece], at(120, 1))).toBeCloseTo(40, 6);
      expect(groundHeight([piece], at(0, 175))).toBeCloseTo(20, 1);
      expect(groundHeight([piece], at(0, -1))).toBe(0);
    },
  );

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

describe("hill crest", () => {
  const close = (point: { x: number; y: number }, x: number, y: number) => {
    expect(point.x).toBeCloseTo(x, 1);
    expect(point.y).toBeCloseTo(y, 1);
  };

  it("[pack.crest#oval] runs along the longer axis where the hill is at full height", () => {
    const piece: TerrainPiece = {
      ...hill("OOOOOOOOOOOOOOOOOOOOO", 240, 20),
      facing: 900,
      size: { type: "area", outline: "oval", width: 240, depth: 160, height: 20 },
    };
    const crest = hillCrest(piece);
    close(crest?.from ?? { x: Number.NaN, y: 0 }, 0, 90);
    close(crest?.to ?? { x: Number.NaN, y: 0 }, 0, -90);
    expect(crest?.height).toBe(20);
    expect(crest?.flatSide).toBe(false);
  });

  it.each(["steep-hill", "wooded-hill"] as const)(
    "[pack.crest] a %s has its crest at its top's height",
    (kind) => {
      expect(hillCrest({ ...hill("OOOOOOOOOOOOOOOOOOOOO", 240, 20), kind })?.height).toBe(20);
    },
  );

  it("[pack.crest] runs along the depth when it is the longer", () => {
    const piece: TerrainPiece = {
      ...BIG,
      size: { type: "area", outline: "oval", width: 160, depth: 240, height: 20 },
    };
    const crest = hillCrest(piece);
    close(crest?.from ?? { x: Number.NaN, y: 0 }, 0, -90);
    close(crest?.to ?? { x: Number.NaN, y: 0 }, 0, 90);
  });

  it("[pack.crest] runs along an edge hill's flat side, the hill on its left", () => {
    const crest = hillCrest(edgeHill(0));
    close(crest?.from ?? { x: Number.NaN, y: 0 }, -150, -100);
    close(crest?.to ?? { x: Number.NaN, y: 0 }, 150, -100);
    expect(crest?.height).toBe(40);
    expect(crest?.flatSide).toBe(true);
  });

  it("is null for a piece that isn't a hill", () => {
    expect(hillCrest(WOOD)).toBeNull();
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
