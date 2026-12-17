import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { distanceToLine, insidePolygon } from "@wargaming/core/model/terrain-footprint.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { cosF, sinF } from "@wargaming/core/model/trig.ts";
import { describe, expect, it } from "vitest";
import {
  CONIFER_TREES,
  CROPS,
  DECIDUOUS_TREES,
  facingAlong,
  fnv1a,
  MUSHROOMS,
  mulberry32,
  ROCK_MASSES,
  type ScatterItem,
  STONES,
  scatter,
} from "#/logic/terrain-scatter.ts";

const WOOD_ID = "W00dXq8_Pw3rTz-k7Ld5A";

function areaPiece(kind: TerrainKind, size: Omit<AreaSize, "type">, id = WOOD_ID): TerrainPiece {
  return { id, kind, position: { x: 0, y: 0 }, facing: 0, size: { type: "area", ...size } };
}

function pathPiece(kind: TerrainKind, points: PlanePoint[], width = 13): TerrainPiece {
  return {
    id: "Pa7hXq8_Pw3rTz-k7Ld5A",
    kind,
    position: { x: 300, y: -200 },
    facing: 450,
    size: { type: "path", width, points },
  };
}

const WOOD = areaPiece("wood", { outline: "oval", width: 254, depth: 203 });

function shoelace(points: readonly PlanePoint[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] as PlanePoint;
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}

function outlineArea(piece: TerrainPiece): number {
  return shoelace(outlinePolygon(piece.size as AreaSize));
}

function insetDistance(piece: TerrainPiece, item: ScatterItem): number {
  const outline = outlinePolygon(piece.size as AreaSize);
  expect(insidePolygon(outline, item)).toBe(true);
  return distanceToLine([...outline, outline[0] as PlanePoint], item);
}

function expectScalesWithin(items: ScatterItem[], min: number, max: number) {
  for (const { scale } of items) {
    expect(scale).toBeGreaterThanOrEqual(min);
    expect(scale).toBeLessThanOrEqual(max);
  }
}

function distance(p: PlanePoint, q: PlanePoint): number {
  return Math.hypot(q.x - p.x, q.y - p.y);
}

describe("terrain scatter seeding", () => {
  it("[terrain.looks#seeded] gives the same items at the same positions, sizes and turns twice", () => {
    const first = scatter(WOOD);
    expect(first.length).toBeGreaterThan(0);
    expect(scatter(structuredClone(WOOD))).toEqual(first);
  });

  it("gives different items for a different ID", () => {
    expect(scatter({ ...WOOD, id: "Other_Pw3rTz-k7Ld5Aaa" })).not.toEqual(scatter(WOOD));
  });

  it("gives new items when the size changes", () => {
    const wider = areaPiece("wood", { outline: "oval", width: 260, depth: 203 });
    expect(scatter(wider)).not.toEqual(scatter(WOOD));
  });

  it("doesn't change when the piece moves or turns", () => {
    expect(scatter({ ...WOOD, position: { x: 400, y: 100 }, facing: 900 })).toEqual(scatter(WOOD));
  });

  it("hashes with FNV-1a and draws with mulberry32", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
    const random = mulberry32(1);
    expect([random(), random()]).toEqual([0.6270739405881613, 0.002735721180215478]);
  });
});

describe("terrain scatter per kind", () => {
  it("[terrain.looks] a wood has one tree per 2,500 mm², mixed, 40–70 mm tall, 10 mm inside", () => {
    const trees = scatter(WOOD);
    expect(trees).toHaveLength(Math.floor(outlineArea(WOOD) / 2500));
    expect(trees.some(({ item }) => (DECIDUOUS_TREES as readonly string[]).includes(item))).toBe(
      true,
    );
    expect(trees.some(({ item }) => (CONIFER_TREES as readonly string[]).includes(item))).toBe(
      true,
    );
    expectScalesWithin(trees, 40, 70);
    for (const tree of trees) {
      expect(insetDistance(WOOD, tree)).toBeGreaterThanOrEqual(10);
    }
  });

  it("[terrain.looks] the smallest wood has at least one tree", () => {
    const small = areaPiece("wood", { outline: "blob-1", width: 50, depth: 50 });
    expect(scatter(small)).toHaveLength(1);
  });

  it("[terrain.looks] a field has crop rows along the facing every 15 mm, 10 mm inside", () => {
    const field = areaPiece("field", { outline: "rounded-rect", width: 254, depth: 152 });
    const crops = scatter(field);
    expect(new Set(crops.map(({ item }) => item)).size).toBe(1);
    expect(CROPS as readonly string[]).toContain(crops[0]?.item);
    const rows = [...new Set(crops.map(({ x }) => x))].sort((a, b) => a - b);
    expect(rows.length).toBeGreaterThan(10);
    rows.slice(1).forEach((x, i) => {
      expect(x - (rows[i] as number)).toBe(15);
    });
    for (const crop of crops) {
      expect(insetDistance(field, crop)).toBeGreaterThanOrEqual(10);
    }
  });

  it("[terrain.looks] rough ground has one stone per 1,500 mm², 3–10 mm across", () => {
    const rough = areaPiece("rough", { outline: "blob-1", width: 203, depth: 152 });
    const stones = scatter(rough);
    expect(stones).toHaveLength(Math.floor(outlineArea(rough) / 1500));
    expect(stones.every(({ item }) => (STONES as readonly string[]).includes(item))).toBe(true);
    expectScalesWithin(stones, 3, 10);
  });

  it("[terrain.looks] rocks are rock masses 20–60 mm tall filling the outline", () => {
    const rocks = areaPiece("rocks", { outline: "blob-2", width: 152, depth: 127 });
    const masses = scatter(rocks);
    expect(masses).toHaveLength(Math.floor(outlineArea(rocks) / 1000));
    expect(masses.every(({ item }) => (ROCK_MASSES as readonly string[]).includes(item))).toBe(
      true,
    );
    expectScalesWithin(masses, 20, 60);
    for (const mass of masses) {
      expect(insetDistance(rocks, mass)).toBeGreaterThanOrEqual(10);
    }
  });

  it("[terrain.looks] a mushroom grove has one mushroom per 3,000 mm², 30–80 mm tall", () => {
    const grove = areaPiece("mushroom-grove", { outline: "blob-3", width: 203, depth: 203 });
    const mushrooms = scatter(grove);
    expect(mushrooms).toHaveLength(Math.floor(outlineArea(grove) / 3000));
    expect(mushrooms.every(({ item }) => (MUSHROOMS as readonly string[]).includes(item))).toBe(
      true,
    );
    expectScalesWithin(mushrooms, 30, 80);
  });

  it.each<[TerrainKind, TerrainPiece]>([
    ["hill", areaPiece("hill", { outline: "oval", width: 305, depth: 203, height: 38 })],
    ["pond", areaPiece("pond", { outline: "oval", width: 203, depth: 152 })],
    [
      "river",
      pathPiece(
        "river",
        [
          { x: 0, y: 0 },
          { x: 300, y: 50 },
        ],
        102,
      ),
    ],
    [
      "road",
      pathPiece(
        "road",
        [
          { x: 0, y: 0 },
          { x: 300, y: 50 },
        ],
        51,
      ),
    ],
  ])("[terrain.looks] a %s has no items", (_, piece) => {
    expect(scatter(piece)).toEqual([]);
  });
});

describe("terrain scatter along paths", () => {
  const Bent = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];

  it("[terrain.looks] a fence has posts every 40 mm along its centre line", () => {
    const posts = scatter(pathPiece("fence", Bent)).filter(({ item }) => item === "fence-post");
    expect(posts.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 80, y: 0 },
      { x: 100, y: 20 },
      { x: 100, y: 60 },
      { x: 100, y: 100 },
    ]);
    expect(posts.every(({ scale }) => scale === 25)).toBe(true);
  });

  it("[terrain.looks] a fence has rails between each two posts", () => {
    const items = scatter(
      pathPiece("fence", [
        { x: 0, y: 0 },
        { x: 0, y: 200 },
      ]),
    );
    const rails = items.filter(({ item }) => item === "fence-rails");
    expect(rails).toEqual(
      [20, 60, 100, 140, 180].map((y) => ({ item: "fence-rails", x: 0, y, scale: 40, turn: 0 })),
    );
  });

  it.each<[TerrainKind, string]>([
    ["hedge", "hedge"],
    ["stone-wall", "stone-wall"],
    ["pipeline", "pipeline-pipes"],
  ])("[terrain.looks] a %s has one segment per centre-line segment", (kind, item) => {
    const segments = scatter(pathPiece(kind, Bent)).filter((each) => each.item === item);
    expect(segments).toEqual([
      { item, x: 50, y: 0, scale: 100, turn: 900 },
      { item, x: 100, y: 50, scale: 100, turn: 0 },
    ]);
  });

  it("[terrain.looks] a pipeline has supports every 50 mm", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 0, y: 200 },
    ];
    const supports = scatter(pathPiece("pipeline", line)).filter(
      ({ item }) => item === "pipe_supportHigh",
    );
    expect(supports.map(({ y }) => y)).toEqual([0, 50, 100, 150, 200]);
    const posts = supports.map(({ x, y }) => ({ x, y }));
    posts.slice(1).forEach((post, i) => {
      expect(distance(posts[i] as PlanePoint, post)).toBe(50);
    });
  });

  it("finds the facing along a vector from the trig table", () => {
    for (const facing of [0, 1, 450, 1234, 1800, 2700, 3599]) {
      expect(facingAlong({ x: 30 * sinF(facing), y: 30 * cosF(facing) })).toBe(facing);
    }
  });
});
