import { closedRing, itemAt, lastOf } from "#/lists.ts";
import type { PlanePoint } from "./geometry.ts";
import type { AreaSize, TerrainPiece } from "./terrain.ts";
import { TERRAIN_KINDS } from "./terrain-kinds.ts";
import { chaikin, outlinePolygon } from "./terrain-outline.ts";
import { cosF, sinF } from "./trig.ts";
import { dot, sub, type Vector } from "./vector.ts";

export type TerrainFootprint =
  | { kind: "polygon"; points: PlanePoint[] }
  | { kind: "path"; line: PlanePoint[]; halfWidth: number };

/** Where a piece lies: all `placer` and `areaPolygon` need of it. */
export type TerrainPose = Pick<TerrainPiece, "position" | "facing">;

const SMOOTH_PATH_ROUNDS = 3;

// req: terrain.footprint
/** The piece's footprint turned to its facing about its position, in table coordinates. */
export function terrainFootprint(piece: TerrainPiece): TerrainFootprint {
  const place = placer(piece);
  const { size } = piece;
  switch (size.type) {
    case "area":
      return { kind: "polygon", points: areaPolygon(piece, size) };
    case "path":
      return {
        kind: "path",
        line: centreLine(piece.kind, size.points).map(place),
        halfWidth: size.width / 2,
      };
    case "model":
      return { kind: "polygon", points: modelRectangle(piece.kind).map(place) };
  }
}

// req: terrain.footprint
/** An area's outline turned to the piece's facing about its position. */
export function areaPolygon(piece: TerrainPose, size: AreaSize): PlanePoint[] {
  return outlinePolygon(size).map(placer(piece));
}

function centreLine(kind: TerrainPiece["kind"], points: readonly PlanePoint[]): PlanePoint[] {
  const smooth = kind === "river" || kind === "road";
  return smooth ? chaikin(points, SMOOTH_PATH_ROUNDS, { closed: false }) : [...points];
}

function modelRectangle(kind: TerrainPiece["kind"]): PlanePoint[] {
  const { width, depth } = TERRAIN_KINDS[kind].size as { width: number; depth: number };
  const u = width / 2;
  const v = depth / 2;
  return [
    { x: -u, y: -v },
    { x: u, y: -v },
    { x: u, y: v },
    { x: -u, y: v },
  ];
}

// req: terrain.footprint
/** Local (x across the facing, y along it) to table coordinates, as a stand's base turns. */
export function placer({ position, facing }: TerrainPose): (local: PlanePoint) => PlanePoint {
  const cos = cosF(facing);
  const sin = sinF(facing);
  return ({ x, y }) => ({
    x: position.x + x * cos + y * sin,
    y: position.y - x * sin + y * cos,
  });
}

// req: terrain.footprint
export function containsPoint(footprint: TerrainFootprint, point: PlanePoint): boolean {
  if (footprint.kind === "path") {
    return distanceToLine(footprint.line, point) <= footprint.halfWidth;
  }
  return insidePolygon(footprint.points, point);
}

// req: terrain.footprint
/** The distance from the point to the footprint's edge, inside or outside it. */
export function distanceToEdge(footprint: TerrainFootprint, point: PlanePoint): number {
  if (footprint.kind === "path") {
    return Math.abs(distanceToLine(footprint.line, point) - footprint.halfWidth);
  }
  return distanceToLine(closedRing(footprint.points), point);
}

/** Even-odd ray casting toward +x. */
export function insidePolygon(points: readonly PlanePoint[], { x, y }: PlanePoint): boolean {
  let inside = false;
  let previous = lastOf(points);
  for (const current of points) {
    const crosses = current.y > y !== previous.y > y;
    if (crosses) {
      const crossingX =
        current.x + ((y - current.y) * (previous.x - current.x)) / (previous.y - current.y);
      inside = crossingX > x ? !inside : inside;
    }
    previous = current;
  }
  return inside;
}

/** The distance from the point to the nearest segment of an open line. */
export function distanceToLine(line: readonly PlanePoint[], point: PlanePoint): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let i = 1; i < line.length; i++) {
    const squared = squaredToSegment(itemAt(line, i - 1), itemAt(line, i), point);
    nearest = Math.min(nearest, squared);
  }
  return Math.sqrt(nearest);
}

function squaredToSegment(p: PlanePoint, q: PlanePoint, point: PlanePoint): number {
  const edge = sub(q, p);
  const length = dot(edge, edge);
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, dot(sub(point, p), edge) / length));
  const offset: Vector = { x: point.x - p.x - edge.x * t, y: point.y - p.y - edge.y * t };
  return dot(offset, offset);
}
