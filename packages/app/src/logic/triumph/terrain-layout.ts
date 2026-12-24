import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { edgePose, type TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import {
  areaPolygon,
  distanceToEdge,
  insidePolygon,
  type TerrainPose,
} from "@wargaming/core/model/terrain-footprint.ts";
import { categoryOf, type Outline } from "@wargaming/core/model/terrain-kinds.ts";
import { drawInteger, drawItem, type RandomSource } from "#/logic/dice-draw.ts";
import { coastPlacement } from "#/logic/terrain-edge-place.ts";
import { toWholeMm } from "#/logic/units.ts";
import {
  areaLimits,
  type MuLimit,
  TRIUMPH_TERRAIN,
  type TriumphAreaShape,
  type TriumphAreaSize,
  type TriumphTerrainKind,
  wideEnoughAcross,
} from "./terrain.ts";
import {
  boxRect,
  CARD_TABLE,
  type CardLocation,
  type CardRect,
  type CardSide,
  type TerrainCard,
} from "./terrain-cards.ts";
import { startHeight } from "./terrain-form.ts";
import type { Water } from "./terrain-rules.ts";
import { layStream } from "./terrain-stream.ts";

/** A numbered area to lay out, at the card location of its number. */
export type LayoutArea = {
  kind: TriumphTerrainKind;
  size: TriumphAreaSize;
  shape: TriumphAreaShape;
};
export type LayoutPieces = { areas: readonly LayoutArea[]; water: Water };
/** A laid-out piece, given an ID when it is placed. */
export type LaidOutPiece = Omit<TerrainPiece, "id">;

const LAYOUT_TRIES = 500;
const POSITION_TRIES = 30;
const SIZE_DRAWS = 100;
const SIZE_STEP_MM = toWholeMm(0.1, "mu");
const OVERLAP_MM = 1;
/** The longest step between the points an outline is tested at. */
const SAMPLE_MM = 4;
const FACINGS = [0, 900, 1800, 2700] as const;
const BLOBS: readonly Outline[] = ["blob-1", "blob-2", "blob-3"];
const SIDE_EDGES: Record<CardSide, TableEdge> = { n: "far", s: "near", e: "right", w: "left" };

type Bounds = CardRect;
type Laid = { piece: LaidOutPiece; polygon: PlanePoint[]; samples: PlanePoint[]; bounds: Bounds };

// req: tgen.layout
/** The areas, then the stream or coast, laid out on the card; null when 500 tries all fail. */
export function layOut(
  card: TerrainCard,
  pieces: LayoutPieces,
  random: RandomSource,
): LaidOutPiece[] | null {
  let largest = pieces.areas.map((area) => largestSize(area, random));
  for (let i = 0; i < LAYOUT_TRIES; i++) {
    const sizes = pieces.areas.map((area, index) =>
      drawAreaSize(area, largest[index] as AreaSize, random),
    );
    const laid = tryLayOut(card, pieces, sizes, random);
    if (laid !== null) {
      return laid;
    }
    largest = sizes;
  }
  return null;
}

function tryLayOut(
  card: TerrainCard,
  pieces: LayoutPieces,
  sizes: readonly AreaSize[],
  random: RandomSource,
): LaidOutPiece[] | null {
  const water = pieces.water === "coast" ? [laidOut(coastPiece(card))] : [];
  const laid = [...water];
  const areas: LaidOutPiece[] = [];
  for (const [index, area] of pieces.areas.entries()) {
    const size = sizes[index] as AreaSize;
    const placed = placeArea(locationOf(card, index), area, size, laid, random);
    if (placed === null) {
      return null;
    }
    laid.push(placed);
    areas.push(placed.piece);
  }
  if (pieces.water === "stream") {
    const stream = layStream(card, laid, random);
    return stream === null ? null : [...areas, stream];
  }
  return [...areas, ...water.map(({ piece }) => piece)];
}

function locationOf(card: TerrainCard, index: number): CardLocation {
  const location = card.locations[index];
  if (location === undefined) {
    throw new Error(`There is no location ${index + 1}`);
  }
  return location;
}

// req: tgen.layout-water
function coastPiece(card: TerrainCard): LaidOutPiece {
  const depth = toWholeMm(TRIUMPH_TERRAIN.coast.depth?.start ?? 0, "mu");
  const { position, facing, size } = coastPlacement(CARD_TABLE, SIDE_EDGES[card.coast], depth);
  return { kind: "coast", position, facing, size };
}

// req: tgen.layout
function placeArea(
  location: CardLocation,
  area: LayoutArea,
  size: AreaSize,
  laid: readonly Laid[],
  random: RandomSource,
): Laid | null {
  for (let i = 0; i < POSITION_TRIES; i++) {
    const pose =
      area.shape === "edge"
        ? edgeAreaPose(location, size, random)
        : ordinaryPose(location, size, random);
    if (pose !== null) {
      const candidate = laidOut({ kind: area.kind, ...pose, size });
      if (!laid.some((other) => overlaps(candidate, other))) {
        return candidate;
      }
    }
  }
  return null;
}

// req: tgen.layout-sizes
/** The area at the largest Width and Depth of its Size and Shape, with an outline drawn for it. */
export function largestSize(area: LayoutArea, random: RandomSource): AreaSize {
  const { width, depth } = areaLimits(area);
  const height = startHeight(area.kind);
  const size: AreaSize = {
    type: "area",
    outline: outlineOf(area, random),
    width: toWholeMm(width.max, "mu"),
    depth: toWholeMm(depth.max, "mu"),
  };
  return height === undefined ? size : { ...size, height: toWholeMm(height, "mu") };
}

// req: tgen.layout-sizes, pack.terrain-across
/**
 * A Width and Depth drawn from the area's minimum up to those of `upTo`, wide enough across; `upTo`
 * itself when 100 draws are not.
 */
export function drawAreaSize(area: LayoutArea, upTo: AreaSize, random: RandomSource): AreaSize {
  const { width, depth } = areaLimits(area);
  for (let i = 0; i < SIZE_DRAWS; i++) {
    const size = {
      ...upTo,
      width: drawUpTo(width, upTo.width, random),
      depth: drawUpTo(depth, upTo.depth, random),
    };
    if (wideEnoughAcross(size, area.size)) {
      return size;
    }
  }
  return upTo;
}

// Steps of 0.1 MU, so an Edge piece's flat side lies on the edge and the fields show it exactly.
function drawUpTo(limit: MuLimit, upTo: number, random: RandomSource): number {
  const min = toWholeMm(limit.min, "mu");
  return min + SIZE_STEP_MM * drawInteger(Math.floor((upTo - min) / SIZE_STEP_MM) + 1, random);
}

// req: tgen.layout-sizes
function outlineOf({ kind, shape }: LayoutArea, random: RandomSource): Outline {
  if (shape === "edge") {
    return "half-oval";
  }
  if (kind === "field" || kind === "village") {
    return "rounded-rect";
  }
  if (categoryOf(kind) === "hill" || kind === "oasis") {
    return "oval";
  }
  return drawItem(BLOBS, random);
}

// req: tgen.layout, terrain.edge-place
/** On the table edge of the location's side, slid at random along it within the box. */
function edgeAreaPose(
  location: CardLocation,
  size: AreaSize,
  random: RandomSource,
): TerrainPose | null {
  const side = location.sides[0] ?? "s";
  const box = boxRect(location.box);
  const alongBox = side === "n" || side === "s" ? [box.minX, box.maxX] : [box.minY, box.maxY];
  const [from = 0, to = 0] = alongBox;
  const along = drawBetween(
    Math.ceil(from + size.width / 2),
    Math.floor(to - size.width / 2),
    random,
  );
  return along === null ? null : edgePose(CARD_TABLE, SIDE_EDGES[side], size, along);
}

// req: tgen.layout
/** A facing at random, and a whole-mm position whose outline is in the box against its sides. */
function ordinaryPose(
  location: CardLocation,
  size: AreaSize,
  random: RandomSource,
): TerrainPose | null {
  const facing = drawItem(FACINGS, random);
  const outline = boundsOf(areaPolygon({ position: { x: 0, y: 0 }, facing }, size));
  const box = boxRect(location.box);
  const sides = location.sides;
  const x = drawBetween(
    ...against(
      Math.ceil(box.minX - outline.minX),
      Math.floor(box.maxX - outline.maxX),
      sides,
      "w",
      "e",
    ),
    random,
  );
  const y = drawBetween(
    ...against(
      Math.ceil(box.minY - outline.minY),
      Math.floor(box.maxY - outline.maxY),
      sides,
      "s",
      "n",
    ),
    random,
  );
  return x === null || y === null ? null : { position: { x, y }, facing };
}

/** The range of a centre coordinate, pinned to its low or high end when that side is touched. */
function against(
  low: number,
  high: number,
  sides: readonly CardSide[],
  lowSide: CardSide,
  highSide: CardSide,
): [number, number] {
  if (sides.includes(lowSide)) {
    return [low, Math.min(low, high)];
  }
  return sides.includes(highSide) ? [Math.max(low, high), high] : [low, high];
}

function drawBetween(low: number, high: number, random: RandomSource): number | null {
  return low > high ? null : low + drawInteger(high - low + 1, random);
}

function laidOut(piece: LaidOutPiece): Laid {
  if (piece.size.type !== "area") {
    throw new Error("Only areas are laid out here");
  }
  const polygon = areaPolygon(piece, piece.size);
  return { piece, polygon, samples: sampled(polygon), bounds: boundsOf(polygon) };
}

function boundsOf(points: readonly PlanePoint[]): Bounds {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

/** The polygon's edge as points at most SAMPLE_MM apart. */
function sampled(polygon: readonly PlanePoint[]): PlanePoint[] {
  return polygon.flatMap((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as PlanePoint;
    const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / SAMPLE_MM));
    return Array.from({ length: steps }, (_, step) => ({
      x: p.x + ((q.x - p.x) * step) / steps,
      y: p.y + ((q.y - p.y) * step) / steps,
    }));
  });
}

// req: tgen.layout
/** Whether the two overlap by more than 1 mm; their outlines needn't be convex. */
function overlaps(a: Laid, b: Laid): boolean {
  if (!boundsOverlap(a.bounds, b.bounds)) {
    return false;
  }
  return deepInside(a.samples, b) || deepInside(b.samples, a);
}

function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return (
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > OVERLAP_MM &&
    Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > OVERLAP_MM
  );
}

function deepInside(points: readonly PlanePoint[], other: Laid): boolean {
  const footprint = { kind: "polygon" as const, points: other.polygon };
  return points.some(
    (point) =>
      inBounds(point, other.bounds) &&
      insidePolygon(other.polygon, point) &&
      distanceToEdge(footprint, point) > OVERLAP_MM,
  );
}

function inBounds({ x, y }: PlanePoint, bounds: Bounds): boolean {
  return x > bounds.minX && x < bounds.maxX && y > bounds.minY && y < bounds.maxY;
}
