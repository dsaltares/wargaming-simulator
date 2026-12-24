import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import { hasFlatSide, type TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { type OutlineSize, outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { toWholeMm } from "#/logic/units.ts";

// req: pack.crest
export function showsCrestLines(gameId: GameId): boolean {
  return gameId === "triumph";
}

// req: pack.terrain
export const TRIUMPH_TERRAIN_KINDS = [
  "hill",
  "steep-hill",
  "wooded-hill",
  "wood",
  "field",
  "rough",
  "marsh",
  "dunes",
  "oasis",
  "village",
  "coast",
  "river",
  "road",
  "bridge-small",
  "ford",
] as const satisfies readonly TerrainKind[];
export type TriumphTerrainKind = (typeof TRIUMPH_TERRAIN_KINDS)[number];

export type TriumphTerrainType = "Open" | "Difficult" | "Impassable";

/** A size's limits and starting value, in MU. */
export type MuLimit = { min: number; max: number; start: number };

export type TriumphTerrain = {
  name: string;
  type: TriumphTerrainType;
  /** A stream's or road's Width. */
  width?: MuLimit;
  /** A coast's Depth. */
  depth?: MuLimit;
};

// req: pack.terrain, pack.terrain-ranges
export const TRIUMPH_TERRAIN: Record<TriumphTerrainKind, TriumphTerrain> = {
  hill: { name: "Gentle hill", type: "Open" },
  "steep-hill": { name: "Steep hill", type: "Difficult" },
  "wooded-hill": { name: "Wooded hill", type: "Difficult" },
  wood: { name: "Woods", type: "Difficult" },
  field: { name: "Ploughed field", type: "Difficult" },
  rough: { name: "Rough", type: "Difficult" },
  marsh: { name: "Marsh", type: "Difficult" },
  dunes: { name: "Dunes", type: "Difficult" },
  oasis: { name: "Oasis", type: "Difficult" },
  village: { name: "Village", type: "Difficult" },
  coast: { name: "Coast", type: "Impassable", depth: { min: 1.5, max: 3, start: 2 } },
  river: { name: "Stream", type: "Difficult", width: { min: 1, max: 2, start: 1.5 } },
  road: { name: "Road", type: "Open", width: { min: 0.5, max: 1, start: 1 } },
  "bridge-small": { name: "Small bridge", type: "Open" },
  ford: { name: "Ford", type: "Open" },
};

// req: pack.terrain-ranges
export const TRIUMPH_COAST_EDGES: readonly TableEdge[] = ["left", "right"];

function isTriumphKind(kind: TerrainKind): kind is TriumphTerrainKind {
  return (TRIUMPH_TERRAIN_KINDS as readonly TerrainKind[]).includes(kind);
}

// req: pack.terrain
/** Triumph!'s entry for the kind in a Triumph! game, or undefined for any other game or kind. */
export function triumphTerrain(gameId: GameId, kind: TerrainKind): TriumphTerrain | undefined {
  return gameId === "triumph" && isTriumphKind(kind) ? TRIUMPH_TERRAIN[kind] : undefined;
}

export type TriumphAreaSize = "small" | "large";
export type TriumphAreaShape = "ordinary" | "edge";
/** A Triumph! area's Size and Shape, which set its limits. */
export type TriumphSizeChoice = { size: TriumphAreaSize; shape: TriumphAreaShape };
export type AreaLimits = { width: MuLimit; depth: MuLimit };

// req: pack.terrain-sizes
export const TRIUMPH_AREA_LIMITS: Record<TriumphAreaSize, Record<TriumphAreaShape, AreaLimits>> = {
  small: {
    ordinary: { width: { min: 4, max: 8, start: 7 }, depth: { min: 4, max: 6, start: 6 } },
    edge: { width: { min: 6, max: 12, start: 9 }, depth: { min: 2, max: 4, start: 3 } },
  },
  large: {
    ordinary: { width: { min: 6, max: 12, start: 12 }, depth: { min: 6, max: 8, start: 8 } },
    edge: { width: { min: 9, max: 16, start: 12 }, depth: { min: 3, max: 6, start: 5 } },
  },
};

// req: pack.terrain-sizes
export function areaLimits({ size, shape }: TriumphSizeChoice): AreaLimits {
  return TRIUMPH_AREA_LIMITS[size][shape];
}

// req: pack.terrain-across
/** The least an ordinary area of the size must measure across in every direction, in MU. */
export const MIN_ACROSS: Record<TriumphAreaSize, number> = { small: 4, large: 6 };

// req: pack.terrain-across
/** Whether the outline, in mm, is wide enough across for the size; true for an edge area. */
export function wideEnoughAcross(outline: OutlineSize, size: TriumphAreaSize): boolean {
  if (hasFlatSide(outline.outline)) {
    return true;
  }
  return Math.round(smallestAcross(outlinePolygon(outline))) >= toWholeMm(MIN_ACROSS[size], "mu");
}

// req: pack.terrain-sizes, pack.terrain-across
/** Whether the size, in mm, is legal for the choice, its outline's width across included. */
export function legalAreaSize(area: OutlineSize, choice: TriumphSizeChoice): boolean {
  const { width, depth } = areaLimits(choice);
  const inRange = (mm: number, { min, max }: MuLimit) =>
    mm >= toWholeMm(min, "mu") && mm <= toWholeMm(max, "mu");
  return (
    inRange(area.width, width) && inRange(area.depth, depth) && wideEnoughAcross(area, choice.size)
  );
}

// req: pack.terrain-across
/**
 * The smallest distance between two parallel lines with the points between them. It is square to
 * one of the convex hull's edges.
 */
export function smallestAcross(points: readonly PlanePoint[]): number {
  const hull = convexHull(points);
  const at = (i: number) => hull[i % hull.length] as PlanePoint;
  let least = Number.POSITIVE_INFINITY;
  let far = 1;
  // Rotating calipers: the farthest point from each edge moves on as the edge does.
  for (let i = 0; i < hull.length; i++) {
    const p = at(i);
    const q = at(i + 1);
    while (distanceToLine(at(far + 1), p, q) > distanceToLine(at(far), p, q)) {
      far += 1;
    }
    least = Math.min(least, distanceToLine(at(far), p, q));
  }
  return least;
}

function distanceToLine(r: PlanePoint, p: PlanePoint, q: PlanePoint): number {
  const length = Math.hypot(q.x - p.x, q.y - p.y);
  return length === 0 ? 0 : Math.abs(cross(p, q, r)) / length;
}

function cross(o: PlanePoint, a: PlanePoint, b: PlanePoint): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Andrew's monotone chain, counter-clockwise, without collinear points. */
function convexHull(points: readonly PlanePoint[]): PlanePoint[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (ordered: PlanePoint[]) => {
    const chain: PlanePoint[] = [];
    for (const point of ordered) {
      while (
        chain.length >= 2 &&
        cross(
          chain[chain.length - 2] as PlanePoint,
          chain[chain.length - 1] as PlanePoint,
          point,
        ) <= 0
      ) {
        chain.pop();
      }
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}
