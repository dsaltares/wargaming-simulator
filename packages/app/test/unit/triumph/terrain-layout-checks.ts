import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { type AreaSize, TerrainPieceSchema } from "@wargaming/core/model/terrain.ts";
import {
  distanceToEdge,
  distanceToLine,
  insidePolygon,
  type TerrainFootprint,
  terrainFootprint,
} from "@wargaming/core/model/terrain-footprint.ts";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "#/logic/terrain-scatter.ts";
import {
  type CardBox,
  type CardSide,
  TERRAIN_CARDS,
  type TerrainCard,
} from "#/logic/triumph/terrain-card-data.ts";
import { cardOf } from "#/logic/triumph/terrain-cards.ts";
import {
  type LaidOutPiece,
  type LayoutArea,
  type LayoutPieces,
  layOut,
} from "#/logic/triumph/terrain-layout.ts";

export const EPSILON = 1e-6;

export function expectWithin(
  size: AreaSize | undefined,
  [minWidth, maxWidth]: [number, number],
  [minDepth, maxDepth]: [number, number],
) {
  expect(Number.isInteger(size?.width) && Number.isInteger(size?.depth)).toBe(true);
  expect(size?.width).toBeGreaterThanOrEqual(minWidth);
  expect(size?.width).toBeLessThanOrEqual(maxWidth);
  expect(size?.depth).toBeGreaterThanOrEqual(minDepth);
  expect(size?.depth).toBeLessThanOrEqual(maxDepth);
}
export const TOLERANCE_MM = 1;
export const GRID_MM = 1;
export const ID = "abcdefghijklmnopqrstu";

export function seeded(seed: number): () => number {
  const random = mulberry32(seed);
  return () => Math.floor(random() * 2 ** 32);
}

export type Rect = { minX: number; minY: number; maxX: number; maxY: number };

export function box(name: CardBox): Rect {
  const column = ["W", "", "E"].indexOf(name.slice(1));
  const minX = -480 + 320 * column;
  const minY = name.startsWith("N") ? 0 : -320;
  return { minX, minY, maxX: minX + 320, maxY: minY + 320 };
}

const polygons = new WeakMap<LaidOutPiece, PlanePoint[]>();

export function polygon(piece: LaidOutPiece): PlanePoint[] {
  const points = polygons.get(piece) ?? polygonOf(piece);
  polygons.set(piece, points);
  return points;
}

function polygonOf(piece: LaidOutPiece): PlanePoint[] {
  const footprint = terrainFootprint({ id: ID, ...piece });
  if (footprint.kind !== "polygon") {
    throw new Error("expected an area");
  }
  return footprint.points;
}

export function extent(points: readonly PlanePoint[]): Rect {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

export function gapToSide(outline: Rect, area: Rect, side: CardSide): number {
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
export function overlapDeeperThanTolerance(a: LaidOutPiece, b: LaidOutPiece): boolean {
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

export const EDGE_FACING: Record<CardSide, number> = { s: 0, w: 900, n: 1800, e: 2700 };

/** The card's half discs: the pieces there are Edge pieces. */
export const EDGE_LOCATIONS: readonly number[] = [1, 5];

export function expectAreaObeysCard(piece: LaidOutPiece, card: TerrainCard, index: number) {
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
  const isEdge = EDGE_LOCATIONS.includes(index + 1);
  const facings = isEdge ? location.sides.map((side) => EDGE_FACING[side]) : [0, 900, 1800, 2700];
  expect(facings).toContain(piece.facing);
  expect(piece.size.type === "area" && piece.size.outline === "half-oval").toBe(isEdge);
  for (const side of location.sides) {
    expect(gapToSide(outline, where, side)).toBeLessThanOrEqual(isEdge ? EPSILON : TOLERANCE_MM);
  }
}

export function sixAreas(): LayoutArea[] {
  const kinds = ["wood", "village", "hill", "marsh", "steep-hill", "field"] as const;
  return kinds.map((kind, i) => ({ kind, size: i < 3 ? "large" : "small" }));
}

export function centreLine(stream: LaidOutPiece): PlanePoint[] {
  const footprint = terrainFootprint({ id: ID, ...stream });
  if (footprint.kind !== "path") {
    throw new Error("expected a path");
  }
  return footprint.line;
}

export function onSide(point: PlanePoint, where: Rect, side: CardSide): boolean {
  const along = side === "n" || side === "s" ? point.x : point.y;
  const [from, to] =
    side === "n" || side === "s" ? [where.minX, where.maxX] : [where.minY, where.maxY];
  return (
    Math.abs(gapToSide({ ...where, ...pointRect(point) }, where, side)) <= EPSILON &&
    along >= from &&
    along <= to
  );
}

export function pointRect({ x, y }: PlanePoint): Rect {
  return { minX: x, minY: y, maxX: x, maxY: y };
}

export function inRect({ x, y }: PlanePoint, where: Rect): boolean {
  return (
    x >= where.minX - EPSILON &&
    x <= where.maxX + EPSILON &&
    y >= where.minY - EPSILON &&
    y <= where.maxY + EPSILON
  );
}

/** Whether a point of the area's edge, every 1 mm or less, or of the centre line lies under the other. */
export function streamOverlaps(stream: LaidOutPiece, area: LaidOutPiece): boolean {
  const line = centreLine(stream);
  const points = polygon(area);
  const halfWidth = stream.size.type === "path" ? stream.size.width / 2 : 0;
  const edge = points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length] as PlanePoint;
    const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / GRID_MM));
    return Array.from({ length: steps }, (_, step) => ({
      x: p.x + ((q.x - p.x) * step) / steps,
      y: p.y + ((q.y - p.y) * step) / steps,
    }));
  });
  const nearby = segmentsByCell(line, halfWidth);
  const outline = extent(points);
  const under = (point: PlanePoint) =>
    (nearby.get(cellOf(point)) ?? []).some(
      (segment) => distanceToLine(segment, point) < halfWidth - EPSILON,
    );
  return (
    line.some((point) => inRect(point, outline) && insidePolygon(points, point)) || edge.some(under)
  );
}

const CELL_MM = 20;

function cellOf({ x, y }: PlanePoint): string {
  return `${Math.floor(x / CELL_MM)} ${Math.floor(y / CELL_MM)}`;
}

/** Each segment of the line under every cell within the reach of it. */
function segmentsByCell(line: readonly PlanePoint[], reach: number): Map<string, PlanePoint[][]> {
  const cells = new Map<string, PlanePoint[][]>();
  line.slice(1).forEach((q, i) => {
    const segment = [line[i] as PlanePoint, q];
    const { minX, minY, maxX, maxY } = extent(segment);
    for (
      let x = Math.floor((minX - reach) / CELL_MM);
      x <= Math.floor((maxX + reach) / CELL_MM);
      x++
    ) {
      for (
        let y = Math.floor((minY - reach) / CELL_MM);
        y <= Math.floor((maxY + reach) / CELL_MM);
        y++
      ) {
        const key = `${x} ${y}`;
        cells.set(key, [...(cells.get(key) ?? []), segment]);
      }
    }
  });
  return cells;
}

export function expectStreamObeysCard(
  stream: LaidOutPiece,
  areas: LaidOutPiece[],
  card: TerrainCard,
) {
  expect(stream).toMatchObject({ kind: "river", facing: 0, size: { type: "path", width: 20 } });
  expect(TerrainPieceSchema.safeParse({ id: ID, ...stream }).success).toBe(true);
  const line = centreLine(stream);
  const [from, to] = card.stream;
  expect(onSide(line[0] as PlanePoint, box(from.box), from.side)).toBe(true);
  expect(onSide(line.at(-1) as PlanePoint, box(to.box), to.side)).toBe(true);
  const boxes = [box(from.box), box(to.box)];
  expect(line.every((point) => boxes.some((where) => inRect(point, where)))).toBe(true);
  for (const area of areas) {
    expect(streamOverlaps(stream, area), `the stream and ${area.kind}`).toBe(false);
  }
}

export function piecesFor(water: LayoutPieces["water"]): LayoutPieces {
  const areas = sixAreas();
  return { areas: water === "stream" ? areas.slice(0, 5) : areas, water };
}

export function expectLayoutObeysRules(
  card: TerrainCard,
  pieces: LayoutPieces,
  laid: LaidOutPiece[],
) {
  const water = pieces.water === null ? 0 : 1;
  expect(laid).toHaveLength(pieces.areas.length + water);
  pieces.areas.forEach((_, i) => {
    expectAreaObeysCard(laid[i] as LaidOutPiece, card, i);
  });
  const areas = laid.slice(0, pieces.areas.length);
  const others = pieces.water === "stream" ? areas : laid;
  others.forEach((a, i) => {
    for (const b of others.slice(i + 1)) {
      expect(overlapDeeperThanTolerance(a, b), `${a.kind} and ${b.kind}`).toBe(false);
    }
  });
  if (pieces.water === "stream") {
    expectStreamObeysCard(laid.at(-1) as LaidOutPiece, areas, card);
  }
}

export const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
export const SEED_HALVES = [SEEDS.slice(0, 10), SEEDS.slice(10)];

/** `tgen.layout#every-card` for one variant, a test per card, way round and half of the seeds. */
export function everyCard(water: LayoutPieces["water"], seedSets = SEED_HALVES) {
  const cases = TERRAIN_CARDS.flatMap(({ number }) =>
    [false, true].flatMap((isTurned) =>
      seedSets.map((seeds) => ({ number, isTurned, water, seeds })),
    ),
  );
  describe("Triumph! terrain layout, every card", () => {
    it.each(cases)(
      "[tgen.layout#every-card] lays out card $number (turned: $isTurned) and water $water, seeds $seeds.0 on",
      ({ number, isTurned, seeds }) => {
        const card = cardOf({ number, turned: isTurned });
        const pieces = piecesFor(water);
        for (const seed of seeds) {
          const laid = layOut(card, pieces, seeded(number * 100 + seed));
          expect(laid).not.toBeNull();
          expectLayoutObeysRules(card, pieces, laid ?? []);
          for (const piece of laid ?? []) {
            expect(TerrainPieceSchema.safeParse({ id: ID, ...piece }).success).toBe(true);
          }
        }
      },
    );
  });
}
