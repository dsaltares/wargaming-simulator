import { closedRing, itemAt, lastOf } from "@wargaming/core/lists.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { distanceToLine, insidePolygon } from "@wargaming/core/model/terrain-footprint.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { cosF, sinF } from "@wargaming/core/model/trig.ts";
import { oasisPool } from "./terrain-water.ts";

// Kenney Nature Kit, Space Kit and KayKit file names, without their extension.
export const DECIDUOUS_TREES = ["tree_default", "tree_oak", "tree_detailed", "tree_fat"] as const;
export const CONIFER_TREES = [
  "tree_cone",
  "tree_pineDefaultA",
  "tree_pineRoundA",
  "tree_pineTallA",
] as const;
export const STONES = ["stone_smallA", "stone_smallB", "stone_smallC", "stone_smallD"] as const;
export const ROCK_MASSES = ["rock_largeA", "rock_largeB", "rock_largeC", "rock_largeD"] as const;
export const MUSHROOMS = [
  "mushroom_red",
  "mushroom_redTall",
  "mushroom_tan",
  "mushroom_tanTall",
] as const;
export const CROPS = ["crops_wheatStageB", "crops_cornStageB", "crops_leafsStageB"] as const;
export const PIPE_SUPPORT = "pipe_supportHigh";
export const REEDS = ["grass_large", "grass"] as const;
export const LILIES = ["lily_large", "lily_small"] as const;
export const PALMS = ["tree_palm", "tree_palmTall", "tree_palmBend"] as const;
export const HOUSES = ["building_home_A_red", "building_home_B_red"] as const;

export const SCATTER_MODEL_ITEMS = [
  ...DECIDUOUS_TREES,
  ...CONIFER_TREES,
  ...STONES,
  ...ROCK_MASSES,
  ...MUSHROOMS,
  ...CROPS,
  PIPE_SUPPORT,
  ...REEDS,
  ...LILIES,
  ...PALMS,
  ...HOUSES,
] as const;
/** Items built from shapes rather than loaded; a fence's rails item is both its rails. */
export const PROCEDURAL_ITEMS = [
  "fence-post",
  "fence-rails",
  "hedge",
  "stone-wall",
  "pipeline-pipes",
  "marsh-pool",
  "dune",
] as const;

export type ScatterItemId =
  (typeof SCATTER_MODEL_ITEMS)[number] | (typeof PROCEDURAL_ITEMS)[number];

/**
 * An item at the piece's facing 0, as an offset from its position. `scale` is its size in mm:
 * the height of an upright item, the width of a stone or a house, the length of a segment. `turn` is a
 * facing in tenths of a degree; a segment runs along it.
 */
export type ScatterItem = {
  item: ScatterItemId;
  x: number;
  y: number;
  scale: number;
  turn: number;
};

type Random = () => number;
type Look = Pick<ScatterItem, "item" | "scale">;

const INSET = 10;
const FACINGS = 3600;
const MAX_ATTEMPTS_PER_ITEM = 200;
const CROP_ROW_STEP = 15;
const CROP_STEP = 10;
const POST_STEP = 40;
const POST_HEIGHT = 25;
const PIPE_SUPPORT_STEP = 50;
const PIPE_SUPPORT_HEIGHT = 30;
const LILY_CHANCE = 0.5;
const MARSH_INSET = 18;
/** A pool's width across its length; `scale` is its length. */
export const POOL_ASPECT = 0.75;
const VILLAGE_INSET = 20;
const HOUSE_SPACING = 45;

/** FNV-1a, 32 bits, over the UTF-16 code units. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: numbers in [0, 1) from a 32-bit seed. */
export function mulberry32(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random: Random, min: number, max: number): number {
  return min + random() * (max - min);
}

function pick<T>(random: Random, items: readonly T[]): T {
  return itemAt(items, Math.floor(random() * items.length));
}

function randomTurn(random: Random): number {
  return Math.floor(random() * FACINGS);
}

type AreaScatter = (size: AreaSize, random: Random) => ScatterItem[];
type PathScatter = (line: readonly PlanePoint[], random: Random) => ScatterItem[];

// req: terrain.looks
const AREA_SCATTERS: Partial<Record<TerrainKind, AreaScatter>> = {
  wood: (size, random) => scatterInside(size, random, { mm2PerItem: 2500, look: tree }),
  field: cropRows,
  rough: (size, random) => scatterInside(size, random, { mm2PerItem: 1500, look: stone }),
  rocks: (size, random) => scatterInside(size, random, { mm2PerItem: 1000, look: rockMass }),
  "mushroom-grove": (size, random) =>
    scatterInside(size, random, { mm2PerItem: 3000, look: mushroom }),
  "steep-hill": (size, random) =>
    scatterInside(size, random, { mm2PerItem: 1500, look: stone, where: onSlope(size) }),
  "wooded-hill": (size, random) => scatterInside(size, random, { mm2PerItem: 2500, look: tree }),
  marsh: marsh,
  dunes: (size, random) => scatterInside(size, random, { mm2PerItem: 2000, look: dune }),
  oasis: (size, random) =>
    scatterInside(size, random, { mm2PerItem: 2000, look: palm, where: outOfPool(size) }),
  village: village,
};

// req: terrain.looks
const PATH_SCATTERS: Partial<Record<TerrainKind, PathScatter>> = {
  fence: fence,
  hedge: (line) => segments(line, "hedge"),
  "stone-wall": (line) => segments(line, "stone-wall"),
  pipeline: pipeline,
};

// req: terrain.looks
/** The piece's scattered items, the same for the same ID and size in every browser. */
export function scatter(piece: TerrainPiece): ScatterItem[] {
  const random = mulberry32(fnv1a(piece.id));
  const { size } = piece;
  if (size.type === "area") {
    return AREA_SCATTERS[piece.kind]?.(size, random) ?? [];
  }
  if (size.type === "path") {
    return PATH_SCATTERS[piece.kind]?.(size.points, random) ?? [];
  }
  return [];
}

function tree(random: Random): Look {
  const kind = random() < 0.5 ? DECIDUOUS_TREES : CONIFER_TREES;
  return { item: pick(random, kind), scale: between(random, 40, 70) };
}

function stone(random: Random): Look {
  return { item: pick(random, STONES), scale: between(random, 3, 10) };
}

function rockMass(random: Random): Look {
  return { item: pick(random, ROCK_MASSES), scale: between(random, 20, 60) };
}

function mushroom(random: Random): Look {
  return { item: pick(random, MUSHROOMS), scale: between(random, 30, 80) };
}

function marshPatch(random: Random): Look {
  if (random() < 0.5) {
    return { item: "marsh-pool", scale: between(random, 20, 35) };
  }
  return { item: pick(random, REEDS), scale: between(random, 10, 25) };
}

function dune(random: Random): Look {
  return { item: "dune", scale: between(random, 5, 12) };
}

function palm(random: Random): Look {
  return { item: pick(random, PALMS), scale: between(random, 40, 70) };
}

function house(random: Random): Look {
  return { item: pick(random, HOUSES), scale: between(random, 30, 40) };
}

type Inset = (point: PlanePoint) => boolean;

/** Whether a point lies inside the outline and at least `inset` mm from its edge. */
function insetOf(outline: readonly PlanePoint[], inset = INSET): Inset {
  const closed = closedRing(outline);
  return (point) => insidePolygon(outline, point) && distanceToLine(closed, point) >= inset;
}

/** Shoelace area of a closed polygon. */
export function polygonArea(points: readonly PlanePoint[]): number {
  let twice = 0;
  let previous = lastOf(points);
  for (const current of points) {
    twice += previous.x * current.y - current.x * previous.y;
    previous = current;
  }
  return Math.abs(twice) / 2;
}

type Scattering = { mm2PerItem: number; look: (random: Random) => Look; where?: Inset };

// req: terrain.looks
/** One item per `mm2PerItem` of outline (at least 1), by rejection sampling inside the inset. */
function scatterInside(
  size: AreaSize,
  random: Random,
  { mm2PerItem, look, where = () => true }: Scattering,
): ScatterItem[] {
  const outline = outlinePolygon(size);
  const count = Math.max(1, Math.floor(polygonArea(outline) / mm2PerItem));
  const inset = insetOf(outline);
  const points = samplePoints(
    { inset: (point) => inset(point) && where(point), size, count },
    random,
  );
  return points.map((point) => ({ ...look(random), ...point, turn: randomTurn(random) }));
}

// req: terrain.looks
/** Whether a point lies on the hill's sides, below its flat top. */
function onSlope(size: AreaSize): Inset {
  const hill: TerrainPiece[] = [
    { id: "", kind: "steep-hill", position: { x: 0, y: 0 }, facing: 0, size },
  ];
  const top = size.height ?? 0;
  return (point) => groundHeight(hill, point) < top;
}

// req: terrain.looks
/**
 * Pools and clumps of reeds, one per 1,000 mm², `MARSH_INSET` inside so the widest pool stays
 * on the base, and a lily on some of the pools.
 */
function marsh(size: AreaSize, random: Random): ScatterItem[] {
  const outline = outlinePolygon(size);
  const closed = closedRing(outline);
  const inside = (point: PlanePoint) => distanceToLine(closed, point) >= MARSH_INSET;
  const patches = scatterInside(size, random, {
    mm2PerItem: 1000,
    look: marshPatch,
    where: inside,
  });
  const lilies = patches
    .filter(({ item }) => item === "marsh-pool")
    .flatMap((pool) => (random() < LILY_CHANCE ? [lilyOn(pool, random)] : []));
  return [...patches, ...lilies];
}

/** A lily a third to a half of the pool's width across, wholly on the pool. */
function lilyOn(pool: ScatterItem, random: Random): ScatterItem {
  const item = pick(random, LILIES);
  const scale = pool.scale * between(random, 0.3, 0.5);
  const reach = (POOL_ASPECT * pool.scale - scale) / 2 / Math.SQRT2;
  return {
    item,
    x: pool.x + between(random, -reach, reach),
    y: pool.y + between(random, -reach, reach),
    scale,
    turn: randomTurn(random),
  };
}

type Sampling = { inset: Inset; size: AreaSize; count: number; apart?: number };

// req: terrain.looks
/**
 * Up to `count` points where `inset` holds, each at least `apart` mm from the others; those
 * found when the attempts run out.
 */
function samplePoints({ inset, size, count, apart = 0 }: Sampling, random: Random) {
  const points: PlanePoint[] = [];
  const free = (point: PlanePoint) =>
    points.every((other) => Math.hypot(point.x - other.x, point.y - other.y) >= apart);
  for (let attempt = 0; attempt < count * MAX_ATTEMPTS_PER_ITEM; attempt++) {
    const point = {
      x: between(random, -size.width / 2, size.width / 2),
      y: between(random, -size.depth / 2, size.depth / 2),
    };
    if (inset(point) && free(point)) {
      points.push(point);
    }
    if (points.length === count) {
      break;
    }
  }
  return points;
}

// req: terrain.looks
/** Whether a point lies outside the oasis's pool. */
function outOfPool(size: AreaSize): Inset {
  const pool = oasisPool(size);
  return (point) => !insidePolygon(pool, point);
}

// req: terrain.looks
/**
 * One house per 4,000 mm² (at least 1), `HOUSE_SPACING` apart and `VILLAGE_INSET` inside; those
 * that fit, or one at the centre when none does.
 */
function village(size: AreaSize, random: Random): ScatterItem[] {
  const outline = outlinePolygon(size);
  const count = Math.max(1, Math.floor(polygonArea(outline) / 4000));
  const inset = insetOf(outline, VILLAGE_INSET);
  const found = samplePoints({ inset, size, count, apart: HOUSE_SPACING }, random);
  const points = found.length > 0 ? found : [{ x: 0, y: 0 }];
  return points.map((point) => ({ ...house(random), ...point, turn: randomTurn(random) }));
}

// req: terrain.looks
/** Rows of one crop along the facing (local y), `CROP_ROW_STEP` apart across it. */
function cropRows(size: AreaSize, random: Random): ScatterItem[] {
  const inset = insetOf(outlinePolygon(size));
  const crop = pick(random, CROPS);
  return gridOf(size.width / 2, CROP_ROW_STEP).flatMap((x) =>
    gridOf(size.depth / 2, CROP_STEP)
      .filter((y) => inset({ x, y }))
      .map((y) => ({ item: crop, x, y, scale: between(random, 10, 15), turn: randomTurn(random) })),
  );
}

/** Multiples of `step` within [-half, half]. */
function gridOf(half: number, step: number): number[] {
  const steps = Math.floor(half / step);
  return Array.from({ length: 2 * steps + 1 }, (_, i) => (i - steps) * step);
}

type Station = { point: PlanePoint; direction: PlanePoint };

function length({ x, y }: PlanePoint): number {
  return Math.sqrt(x * x + y * y);
}

/** The points every `step` mm along the line from its start, with the direction there. */
function stationsAlong(line: readonly PlanePoint[], step: number): Station[] {
  const stations: Station[] = [];
  let walked = 0;
  let next = 0;
  for (let i = 1; i < line.length; i++) {
    const p = itemAt(line, i - 1);
    const q = itemAt(line, i);
    const direction = { x: q.x - p.x, y: q.y - p.y };
    const span = length(direction);
    for (; next <= walked + span; next += step) {
      const t = (next - walked) / span;
      stations.push({ point: { x: p.x + direction.x * t, y: p.y + direction.y * t }, direction });
    }
    walked += span;
  }
  return stations;
}

// req: terrain.looks
/** The facing whose direction (sin, cos) lies closest to the vector's, from the trig table. */
export function facingAlong({ x, y }: PlanePoint): number {
  const along = (facing: number) => x * sinF(facing) + y * cosF(facing);
  const best = (candidates: number[]) => candidates.reduce((a, b) => (along(b) > along(a) ? b : a));
  const coarse = best(Array.from({ length: FACINGS / 10 }, (_, i) => i * 10));
  const fine = Array.from({ length: 21 }, (_, i) => (coarse - 10 + i + FACINGS) % FACINGS);
  return best(fine);
}

/** An item spanning from p to q, at its middle. */
function spanning(item: ScatterItemId, p: PlanePoint, q: PlanePoint): ScatterItem {
  const direction = { x: q.x - p.x, y: q.y - p.y };
  return {
    item,
    x: (p.x + q.x) / 2,
    y: (p.y + q.y) / 2,
    scale: length(direction),
    turn: facingAlong(direction),
  };
}

function upright(item: ScatterItemId, height: number) {
  return ({ point, direction }: Station): ScatterItem => ({
    item,
    ...point,
    scale: height,
    turn: facingAlong(direction),
  });
}

// req: terrain.looks
/** Posts every `POST_STEP` mm along the centre line, the rails between each two. */
function fence(line: readonly PlanePoint[]): ScatterItem[] {
  const posts = stationsAlong(line, POST_STEP);
  const rails = posts
    .slice(1)
    .map((station, i) => spanning("fence-rails", itemAt(posts, i).point, station.point));
  return [...posts.map(upright("fence-post", POST_HEIGHT)), ...rails];
}

// req: terrain.looks
/** One item per centre-line segment. */
function segments(line: readonly PlanePoint[], item: ScatterItemId): ScatterItem[] {
  return line.slice(1).map((q, i) => spanning(item, itemAt(line, i), q));
}

// req: terrain.looks
function pipeline(line: readonly PlanePoint[]): ScatterItem[] {
  const supports = stationsAlong(line, PIPE_SUPPORT_STEP).map(
    upright(PIPE_SUPPORT, PIPE_SUPPORT_HEIGHT),
  );
  return [...segments(line, "pipeline-pipes"), ...supports];
}
