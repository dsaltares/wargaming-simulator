import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { describe, expect, it } from "vitest";
import { smallestAcross } from "#/logic/triumph/terrain.ts";
import { cardOf } from "#/logic/triumph/terrain-cards.ts";
import {
  drawAreaSize,
  type LaidOutPiece,
  type LayoutArea,
  type LayoutPieces,
  layOut,
  type ShapedArea,
} from "#/logic/triumph/terrain-layout.ts";
import {
  centreLine,
  expectWithin,
  piecesFor,
  polygon,
  SEEDS,
  seeded,
  sixAreas,
  streamOverlaps,
} from "./terrain-layout-checks.ts";

describe("Triumph! terrain layout", () => {
  it("gives the same layout for the same random numbers, and another for others", () => {
    const card = cardOf({ number: 7, turned: false });
    const pieces: LayoutPieces = { areas: sixAreas(), water: "coast" };
    expect(layOut(card, pieces, seeded(5))).toEqual(layOut(card, pieces, seeded(5)));
    expect(layOut(card, pieces, seeded(5))).not.toEqual(layOut(card, pieces, seeded(6)));
  });

  it("[tgen.layout-sizes#examples] lays out a Large Village, a Small Marsh and a Small Edge Steep hill", () => {
    const card = cardOf({ number: 1, turned: false });
    const areas: LayoutArea[] = [
      { kind: "steep-hill", size: "small" },
      { kind: "village", size: "large" },
      { kind: "marsh", size: "small" },
    ];
    const marshOutlines = new Set<string>();
    const villageWidths = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const laid = layOut(card, { areas, water: null }, seeded(seed)) ?? [];
      const [hill, village, marsh] = laid.map(({ size }) => size as AreaSize);
      expect(village).toMatchObject({ type: "area", outline: "rounded-rect" });
      expectWithin(village, [120, 240], [120, 160]);
      expect(marsh?.outline).toMatch(/^blob-[123]$/);
      expectWithin(marsh, [80, 160], [80, 120]);
      expect(smallestAcross(outlinePolygon(marsh as AreaSize))).toBeGreaterThanOrEqual(79.5);
      expect(hill).toMatchObject({ type: "area", outline: "half-oval", height: 30 });
      expectWithin(hill, [120, 240], [40, 80]);
      marshOutlines.add(marsh?.outline ?? "");
      villageWidths.add(village?.width ?? 0);
    }
    expect([...marshOutlines].sort()).toEqual(["blob-1", "blob-2", "blob-3"]);
    expect(villageWidths.size).toBeGreaterThan(1);
  });

  it("[tgen.layout-sizes#smaller] draws a Large Village of 200 × 140 mm again within 120–200 × 120–140 mm", () => {
    const village: ShapedArea = { kind: "village", size: "large", shape: "ordinary" };
    const last: AreaSize = { type: "area", outline: "rounded-rect", width: 200, depth: 140 };
    const widths = new Set<number>();
    for (let seed = 1; seed <= 50; seed++) {
      const size = drawAreaSize(village, last, seeded(seed));
      expect(size.outline).toBe("rounded-rect");
      expectWithin(size, [120, 200], [120, 140]);
      widths.add(size.width);
    }
    expect(widths.size).toBeGreaterThan(1);
  });

  it("[tgen.layout-water#stream] lays a stream on card 1 down its west column, clear of five pieces", () => {
    const card = cardOf({ number: 1, turned: false });
    const pieces = piecesFor("stream");
    const ends = new Set<string>();
    for (const seed of SEEDS) {
      const laid = layOut(card, pieces, seeded(seed)) ?? [];
      const stream = laid.at(-1) as LaidOutPiece;
      expect(laid).toHaveLength(6);
      expect(stream.kind).toBe("river");
      expect(stream.size).toMatchObject({ type: "path", width: 20 });
      const line = centreLine(stream);
      const first = line[0] as PlanePoint;
      const last = line.at(-1) as PlanePoint;
      expect(first.y).toBe(320);
      expect(last.y).toBe(-320);
      for (const { x } of line) {
        expect(x).toBeGreaterThanOrEqual(-480);
        expect(x).toBeLessThanOrEqual(-160);
      }
      for (const area of laid.slice(0, 5)) {
        expect(streamOverlaps(stream, area)).toBe(false);
      }
      ends.add(`${first.x} ${last.x}`);
    }
    expect(ends.size).toBeGreaterThan(1);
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
    const areas = sixAreas();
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

  it.each([
    { turned: false, first: { facing: 900, x: -480 }, fifth: { facing: 0, y: -320 } },
    { turned: true, first: { facing: 2700, x: 480 }, fifth: { facing: 1800, y: 320 } },
  ])(
    "[tgen.layout#half-discs] on card 1 (turned: $turned), pieces 1 and 5 are half ovals on the table edge and the others blobs",
    ({ turned, first, fifth }) => {
      const areas: LayoutArea[] = Array.from({ length: 5 }, () => ({
        kind: "wood",
        size: "small",
      }));
      for (const seed of SEEDS) {
        const laid = layOut(cardOf({ number: 1, turned }), { areas, water: null }, seeded(seed));
        expect(laid).toHaveLength(5);
        const [one, two, three, four, five] = laid as LaidOutPiece[];
        expectHalfDisc(one as LaidOutPiece, first);
        expectHalfDisc(five as LaidOutPiece, fifth);
        for (const piece of [two, three, four]) {
          expect(piece?.size).toMatchObject({ outline: expect.stringMatching(/^blob-[123]$/) });
        }
      }
    },
  );
});

type FlatSide = { facing: number; x?: number; y?: number };

/** A half oval that reaches the table edge at x (or y) and no further, along a straight side. */
function expectHalfDisc(piece: LaidOutPiece, { facing, x, y }: FlatSide) {
  expect(piece).toMatchObject({ facing, size: { outline: "half-oval" } });
  const edge = (x ?? y) as number;
  const values = polygon(piece).map((point) => (x === undefined ? point.y : point.x));
  expect(edge < 0 ? Math.min(...values) : Math.max(...values)).toBeCloseTo(edge, 6);
  const onEdge = values.filter((value) => Math.abs(value - edge) < 1e-6);
  expect(onEdge.length).toBeGreaterThanOrEqual(2);
}
