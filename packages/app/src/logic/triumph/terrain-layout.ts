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
  locationShape,
  type TerrainCard,
} from "./terrain-cards.ts";
import { startHeight } from "./terrain-form.ts";
import type { Water } from "./terrain-rules.ts";
import { layStream } from "./terrain-stream.ts";

/** A numbered area to lay out, at the card location of its number. */
export type LayoutArea = { kind: TriumphTerrainKind; size: TriumphAreaSize };
/** An area with the Shape of its card location. */
export type ShapedArea = LayoutArea & { shape: TriumphAreaShape };
export type LayoutPieces = { areas: readonly LayoutArea[]; water: Water };
/** A laid-out piece, given an ID when it is placed. */
export type LaidOutPiece = Omit<TerrainPiece, "id">;

const LAYOUT_TRIES = 500;
const POSITION_TRIES = 30;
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
  const areas = pieces.areas.map(shaped);
  let largest = areas.map((area) => largestSize(area, random));
  for (let i = 0; i < LAYOUT_TRIES; i++) {
    const sizes = areas.map((area, index) =>
      drawAreaSize(area, largest[index] as AreaSize, random),
    );
    const laid = tryLayOut(card, { areas, water: pieces.water }, sizes, random);
    if (laid !== null) {
      return laid;
    }
    largest = sizes;
  }
  return null;
}

function shaped(area: LayoutArea, index: number): ShapedArea {
  return { ...area, shape: locationShape(index + 1) };
}

type ShapedPieces = { areas: readonly ShapedArea[]; water: Water };

function tryLayOut(
  card: TerrainCard,
  pieces: ShapedPieces,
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
  area: ShapedArea,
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
export function largestSize(area: ShapedArea, random: RandomSource): AreaSize {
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
 * A Width, then a Depth, drawn in 0.1 MU steps from the least that is wide enough across up to those
 * of `upTo`, which must be. Stretching an outline never makes it narrower, so the least is searched.
 */
export function drawAreaSize(area: ShapedArea, upTo: AreaSize, random: RandomSource): AreaSize {
  const { width, depth } = areaLimits(area);
  const wide = (w: number, d: number) => wideEnough({ ...upTo, width: w, depth: d }, area.size);
  const drawnWidth = drawFrom(
    leastWideEnough(toWholeMm(width.min, "mu"), upTo.width, (w) => wide(w, upTo.depth)),
    upTo.width,
    random,
  );
  const drawnDepth = drawFrom(
    leastWideEnough(toWholeMm(depth.min, "mu"), upTo.depth, (d) => wide(drawnWidth, d)),
    upTo.depth,
    random,
  );
  return wide(drawnWidth, drawnDepth) ? { ...upTo, width: drawnWidth, depth: drawnDepth } : upTo;
}

/** The least of low, low + 0.1 MU, … up to high that is wide enough, by bisection. */
function leastWideEnough(low: number, high: number, isWide: (mm: number) => boolean): number {
  let lowStep = 0;
  let highStep = Math.floor((high - low) / SIZE_STEP_MM);
  while (lowStep < highStep) {
    const middle = (lowStep + highStep) >> 1;
    if (isWide(low + middle * SIZE_STEP_MM)) {
      highStep = middle;
    } else {
      lowStep = middle + 1;
    }
  }
  return low + lowStep * SIZE_STEP_MM;
}

// Steps of 0.1 MU, so an Edge piece's flat side lies on the edge and the fields show it exactly.
function drawFrom(low: number, high: number, random: RandomSource): number {
  return low + SIZE_STEP_MM * drawInteger(Math.floor((high - low) / SIZE_STEP_MM) + 1, random);
}

// smallestAcross is slow, and the 0.1 MU steps give few sizes, so each is measured once.
const WIDE_ENOUGH = new Map<string, boolean>();

function wideEnough(size: AreaSize, areaSize: TriumphAreaSize): boolean {
  const key = `${size.outline} ${size.width} ${size.depth} ${areaSize}`;
  let wide = WIDE_ENOUGH.get(key);
  if (wide === undefined) {
    wide = wideEnoughAcross(size, areaSize);
    WIDE_ENOUGH.set(key, wide);
  }
  return wide;
}

// req: tgen.layout-sizes
function outlineOf({ kind, shape }: ShapedArea, random: RandomSource): Outline {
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
