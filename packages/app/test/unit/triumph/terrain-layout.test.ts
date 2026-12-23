import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { TerrainPieceSchema } from "@wargaming/core/model/terrain.ts";
import {
  distanceToEdge,
  insidePolygon,
  type TerrainFootprint,
  terrainFootprint,
} from "@wargaming/core/model/terrain-footprint.ts";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "#/logic/terrain-scatter.ts";
import {
  type CardBox,
  type CardSide,
  cardOf,
  TERRAIN_CARDS,
  type TerrainCard,
} from "#/logic/triumph/terrain-cards.ts";
import {
  type LaidOutPiece,
  type LayoutArea,
  type LayoutPieces,
  layOut,
} from "#/logic/triumph/terrain-layout.ts";

const EPSILON = 1e-6;
const TOLERANCE_MM = 1;
const GRID_MM = 1;
const ID = "abcdefghijklmnopqrstu";

function seeded(seed: number): () => number {
  const random = mulberry32(seed);
  return () => Math.floor(random() * 2 ** 32);
}

type Rect = { minX: number; minY: number; maxX: number; maxY: number };

function box(name: CardBox): Rect {
  const column = ["W", "", "E"].indexOf(name.slice(1));
  const minX = -480 + 320 * column;
  const minY = name.startsWith("N") ? 0 : -320;
  return { minX, minY, maxX: minX + 320, maxY: minY + 320 };
}

function polygon(piece: LaidOutPiece): PlanePoint[] {
  const footprint = terrainFootprint({ id: ID, ...piece });
  if (footprint.kind !== "polygon") {
    throw new Error("expected an area");
  }
  return footprint.points;
}

function extent(points: readonly PlanePoint[]): Rect {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

function gapToSide(outline: Rect, area: Rect, side: CardSide): number {
  switch (side) {
    case "n":
      return area.maxY - outline.maxY;
    case "s":
      return outline.minY - area.minY;
    case "e":
      return area.maxX - outline.maxX;
    case "w":
      return outline.minX - area.minX;
  }
}

/** Whether a point of a 1 mm grid lies more than half the tolerance inside both pieces. */
function overlapDeeperThanTolerance(a: LaidOutPiece, b: LaidOutPiece): boolean {
  const pa = polygon(a);
  const pb = polygon(b);
  const ea = extent(pa);
  const eb = extent(pb);
  const fa: TerrainFootprint = { kind: "polygon", points: pa };
  const fb: TerrainFootprint = { kind: "polygon", points: pb };
  const depth = TOLERANCE_MM / 2;
  for (
    let x = Math.max(ea.minX, eb.minX) + depth;
    x < Math.min(ea.maxX, eb.maxX) - depth;
    x += GRID_MM
  ) {
    for (
      let y = Math.max(ea.minY, eb.minY) + depth;
      y < Math.min(ea.maxY, eb.maxY) - depth;
      y += GRID_MM
    ) {
      const point = { x, y };
      if (
        insidePolygon(pa, point) &&
        insidePolygon(pb, point) &&
        distanceToEdge(fa, point) > depth &&
        distanceToEdge(fb, point) > depth
      ) {
        return true;
      }
    }
  }
  return false;
}

const EDGE_FACING: Record<CardSide, number> = { s: 0, w: 900, n: 1800, e: 2700 };

function expectAreaObeysCard(
  piece: LaidOutPiece,
  area: LayoutArea,
  card: TerrainCard,
  index: number,
) {
  const location = card.locations[index];
  if (location === undefined) {
    throw new Error("no location");
  }
  const where = box(location.box);
  const outline = extent(polygon(piece));
  expect(Number.isInteger(piece.position.x) && Number.isInteger(piece.position.y)).toBe(true);
  for (const side of ["n", "s", "e", "w"] as const) {
    expect(gapToSide(outline, where, side)).toBeGreaterThanOrEqual(-EPSILON);
  }
  for (const side of location.sides) {
    expect(gapToSide(outline, where, side)).toBeLessThanOrEqual(TOLERANCE_MM);
  }
  if (area.shape === "edge") {
    const side = location.sides[0] as CardSide;
    expect(piece.facing).toBe(EDGE_FACING[side]);
    expect(gapToSide(outline, where, side)).toBeLessThanOrEqual(EPSILON);
  } else {
    expect([0, 900, 1800, 2700]).toContain(piece.facing);
  }
}

function sixAreas(shape: LayoutArea["shape"]): LayoutArea[] {
  const kinds = ["wood", "village", "hill", "marsh", "steep-hill", "field"] as const;
  return kinds.map((kind, i) => ({
    kind,
    size: i < 3 ? "large" : "small",
    shape: i === 0 || i === 4 ? shape : "ordinary",
  }));
}

function expectLayoutObeysRules(card: TerrainCard, pieces: LayoutPieces, laid: LaidOutPiece[]) {
  const coast = pieces.water === "coast" ? 1 : 0;
  expect(laid).toHaveLength(pieces.areas.length + coast);
  pieces.areas.forEach((area, i) => {
    expectAreaObeysCard(laid[i] as LaidOutPiece, area, card, i);
  });
  laid.forEach((a, i) => {
    for (const b of laid.slice(i + 1)) {
      expect(overlapDeeperThanTolerance(a, b), `${a.kind} and ${b.kind}`).toBe(false);
    }
  });
}

const CASES = TERRAIN_CARDS.flatMap(({ number }) =>
  [false, true].flatMap((isTurned) =>
    (["ordinary", "edge"] as const).flatMap((shape) =>
      [null, "coast" as const].map((water) => ({ number, isTurned, shape, water })),
    ),
  ),
);

describe("Triumph! terrain layout", () => {
  it.each(CASES)(
    "lays out six areas, three Large, on card $number (turned: $isTurned) with $shape edges and water $water",
    ({ number, isTurned, shape, water }) => {
      const card = cardOf({ number, turned: isTurned });
      const pieces: LayoutPieces = { areas: sixAreas(shape), water };
      for (const seed of [1, 2]) {
        const laid = layOut(card, pieces, seeded(number * 100 + seed));
        expect(laid).not.toBeNull();
        expectLayoutObeysRules(card, pieces, laid ?? []);
        for (const piece of laid ?? []) {
          expect(TerrainPieceSchema.safeParse({ id: ID, ...piece }).success).toBe(true);
        }
      }
    },
  );

  it("gives the same layout for the same random numbers, and another for others", () => {
    const card = cardOf({ number: 7, turned: false });
    const pieces: LayoutPieces = { areas: sixAreas("edge"), water: "coast" };
    expect(layOut(card, pieces, seeded(5))).toEqual(layOut(card, pieces, seeded(5)));
    expect(layOut(card, pieces, seeded(5))).not.toEqual(layOut(card, pieces, seeded(6)));
  });

  it("[tgen.layout-sizes#examples] lays out a Large Village, a Small Marsh and a Small Edge Steep hill", () => {
    const card = cardOf({ number: 1, turned: false });
    const areas: LayoutArea[] = [
      { kind: "steep-hill", size: "small", shape: "edge" },
      { kind: "village", size: "large", shape: "ordinary" },
      { kind: "marsh", size: "small", shape: "ordinary" },
    ];
    const marshOutlines = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const [hill, village, marsh] = layOut(card, { areas, water: null }, seeded(seed)) ?? [];
      expect(village?.size).toEqual({
        type: "area",
        outline: "rounded-rect",
        width: 240,
        depth: 160,
      });
      expect(marsh?.size).toMatchObject({ type: "area", width: 140, depth: 120 });
      expect(hill?.size).toEqual({
        type: "area",
        outline: "half-oval",
        width: 180,
        depth: 60,
        height: 30,
      });
      marshOutlines.add(marsh?.size.type === "area" ? marsh.size.outline : "");
    }
    expect([...marshOutlines].sort()).toEqual(["blob-1", "blob-2", "blob-3"]);
  });

  it("[tgen.layout-water#coast] lays a coast on card 1 as a shore 640 × 40 mm at (460, 0) facing 2700", () => {
    const card = cardOf({ number: 1, turned: false });
    const coast = {
      kind: "coast",
      position: { x: 460, y: 0 },
      facing: 2700,
      size: { type: "area", outline: "shore", width: 640, depth: 40 },
    };
    expect(layOut(card, { areas: [], water: "coast" }, seeded(1))).toEqual([coast]);
    const areas = sixAreas("ordinary");
    const laid = layOut(card, { areas, water: "coast" }, seeded(2));
    expect(laid?.at(-1)).toEqual(coast);
  });

  it("[tgen.layout-water#coast] lays the coast of a turned card 1 on the left edge", () => {
    const laid = layOut(
      cardOf({ number: 1, turned: true }),
      { areas: [], water: "coast" },
      seeded(1),
    );
    expect(laid?.[0]).toMatchObject({ kind: "coast", position: { x: -460, y: 0 }, facing: 900 });
  });
});
