import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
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
  HOUSES,
  LILIES,
  MUSHROOMS,
  mulberry32,
  PALMS,
  POOL_ASPECT,
  REEDS,
  ROCK_MASSES,
  type ScatterItem,
  STONES,
  scatter,
} from "#/logic/terrain-scatter.ts";
import { oasisPool } from "#/logic/terrain-water.ts";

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

/** Each existing kind's count, first and last item for `WOOD_ID`, as main drew them before #483. */
const KEPT: [TerrainPiece, number, ScatterItem, ScatterItem][] = [
  [
    WOOD,
    16,
    {
      item: "tree_default",
      scale: 58.26527407160029,
      x: -61.31695296661928,
      y: 8.263448273064569,
      turn: 3065,
    },
    {
      item: "tree_cone",
      scale: 52.04879916505888,
      x: -41.101807666476816,
      y: 39.39720543380827,
      turn: 3436,
    },
  ],
  [
    areaPiece("field", { outline: "rounded-rect", width: 254, depth: 152 }),
    195,
    { item: "crops_wheatStageB", x: -105, y: -60, scale: 14.737871087854728, turn: 930 },
    { item: "crops_wheatStageB", x: 105, y: 60, scale: 12.614995390176773, turn: 152 },
  ],
  [
    areaPiece("rough", { outline: "blob-1", width: 203, depth: 152 }),
    10,
    {
      item: "stone_smallD",
      scale: 4.1251937879715115,
      x: -49.00528130796738,
      y: 6.187409544363618,
      turn: 3159,
    },
    {
      item: "stone_smallC",
      scale: 8.292459997581318,
      x: 3.924049655906856,
      y: 9.5804890897125,
      turn: 1009,
    },
  ],
  [
    areaPiece("rocks", { outline: "blob-2", width: 152, depth: 127 }),
    9,
    {
      item: "rock_largeD",
      scale: 26.429678788408637,
      x: -36.693609649315476,
      y: 5.16974350088276,
      turn: 3159,
    },
    {
      item: "rock_largeC",
      scale: 30.058479262515903,
      x: 2.9382046684622765,
      y: 8.004750752588734,
      turn: 2909,
    },
  ],
  [
    areaPiece("mushroom-grove", { outline: "blob-3", width: 203, depth: 203 }),
    6,
    {
      item: "mushroom_red",
      scale: 40.77163906302303,
      x: -49.00528130796738,
      y: 8.263448273064569,
      turn: 495,
    },
    {
      item: "mushroom_red",
      scale: 55.96651469357312,
      x: 22.41542789223604,
      y: 10.032058899989352,
      turn: 2026,
    },
  ],
];

const SHAPES = ["oval", "half-oval"] as const;

const NEW_KINDS: [TerrainKind, number | undefined][] = [
  ["steep-hill", 51],
  ["wooded-hill", 38],
  ["marsh", undefined],
  ["dunes", undefined],
  ["oasis", undefined],
  ["village", undefined],
];

function shapedPiece(kind: TerrainKind, outline: (typeof SHAPES)[number], height?: number) {
  const depth = outline === "oval" ? 203 : 127;
  return areaPiece(kind, {
    outline,
    width: 254,
    depth,
    ...(height === undefined ? {} : { height }),
  });
}

function ofItems(items: ScatterItem[], ids: readonly string[]): ScatterItem[] {
  return items.filter(({ item }) => ids.includes(item));
}

describe("terrain scatter of the Triumph! kinds", () => {
  it.each(KEPT)(
    "[terrain.looks#seeded] an existing %# keeps the items it had for the same ID and size",
    (piece, count, first, last) => {
      const items = scatter(piece);
      expect(items).toHaveLength(count);
      expect(items[0]).toEqual(first);
      expect(items.at(-1)).toEqual(last);
    },
  );

  it.each(
    NEW_KINDS.flatMap(([kind, height]) => SHAPES.map((shape) => [kind, shape, height] as const)),
  )("[terrain.looks#seeded] a %s as a %s gives the same items twice", (kind, shape, height) => {
    const piece = shapedPiece(kind, shape, height);
    const first = scatter(piece);
    expect(first.length).toBeGreaterThan(0);
    expect(scatter(structuredClone(piece))).toEqual(first);
  });

  it.each(SHAPES)(
    "[terrain.looks#kinds] a steep hill as a %s has one stone per 1,500 mm², 3–10 mm, on its sides",
    (shape) => {
      const hill = shapedPiece("steep-hill", shape, 51);
      const stones = scatter(hill);
      expect(stones).toHaveLength(Math.floor(outlineArea(hill) / 1500));
      expect(ofItems(stones, STONES)).toHaveLength(stones.length);
      expectScalesWithin(stones, 3, 10);
      for (const stone of stones) {
        expect(groundHeight([hill], stone)).toBeGreaterThan(0);
        expect(groundHeight([hill], stone)).toBeLessThan(51);
      }
    },
  );

  it.each(SHAPES)(
    "[terrain.looks#kinds] a wooded hill as a %s has a wood's trees, 10 mm inside",
    (shape) => {
      const hill = shapedPiece("wooded-hill", shape, 38);
      const trees = scatter(hill);
      expect(trees).toHaveLength(Math.floor(outlineArea(hill) / 2500));
      expect(ofItems(trees, DECIDUOUS_TREES).length).toBeGreaterThan(0);
      expect(ofItems(trees, CONIFER_TREES).length).toBeGreaterThan(0);
      expectScalesWithin(trees, 40, 70);
      for (const tree of trees) {
        expect(insetDistance(hill, tree)).toBeGreaterThanOrEqual(10);
      }
    },
  );

  it.each(SHAPES)(
    "[terrain.looks#kinds] a marsh as a %s has one pool or clump of reeds per 1,000 mm²",
    (shape) => {
      const marsh = shapedPiece("marsh", shape);
      const items = scatter(marsh);
      const pools = ofItems(items, ["marsh-pool"]);
      const reeds = ofItems(items, REEDS);
      expect(pools.length + reeds.length).toBe(Math.floor(outlineArea(marsh) / 1000));
      expect(pools.length).toBeGreaterThan(0);
      expect(reeds.length).toBeGreaterThan(0);
      expectScalesWithin(reeds, 10, 25);
      for (const patch of [...pools, ...reeds]) {
        expect(insetDistance(marsh, patch)).toBeGreaterThanOrEqual(patch.scale / 2);
      }
    },
  );

  it("[terrain.looks#kinds] a marsh's lilies lie wholly on its pools", () => {
    const items = scatter(shapedPiece("marsh", "oval"));
    const pools = ofItems(items, ["marsh-pool"]);
    const lilies = ofItems(items, LILIES);
    expect(lilies.length).toBeGreaterThan(0);
    expect(lilies.length).toBeLessThanOrEqual(pools.length);
    for (const lily of lilies) {
      const on = pools.some(
        (pool) => distance(pool, lily) + lily.scale / 2 <= (pool.scale * POOL_ASPECT) / 2 + 1e-9,
      );
      expect(on, `${lily.item} at ${lily.x}, ${lily.y}`).toBe(true);
    }
  });

  it.each(SHAPES)(
    "[terrain.looks#kinds] dunes as a %s have one crescent mound per 2,000 mm², 5–12 mm tall",
    (shape) => {
      const dunes = shapedPiece("dunes", shape);
      const mounds = scatter(dunes);
      expect(mounds).toHaveLength(Math.floor(outlineArea(dunes) / 2000));
      expect(ofItems(mounds, ["dune"])).toHaveLength(mounds.length);
      expectScalesWithin(mounds, 5, 12);
    },
  );
});

describe("terrain scatter of oases and villages", () => {
  it.each(SHAPES)(
    "[terrain.looks#kinds] an oasis as a %s has one palm per 2,000 mm², 40–70 mm, out of its pool",
    (shape) => {
      const oasis = shapedPiece("oasis", shape);
      const pool = oasisPool(oasis.size as AreaSize);
      const palms = scatter(oasis);
      expect(palms).toHaveLength(Math.floor(outlineArea(oasis) / 2000));
      expect(ofItems(palms, PALMS)).toHaveLength(palms.length);
      expectScalesWithin(palms, 40, 70);
      for (const palm of palms) {
        expect(insetDistance(oasis, palm)).toBeGreaterThanOrEqual(10);
        expect(insidePolygon(pool, palm), `palm at ${palm.x}, ${palm.y}`).toBe(false);
      }
    },
  );

  it.each([
    ["rounded-rect", 254, 203],
    ["oval", 254, 203],
    ["half-oval", 254, 127],
  ] as const)(
    "[terrain.looks#kinds] a village as a %s has one house per 4,000 mm², 30–40 mm wide, 45 mm apart and 20 mm inside",
    (outline, width, depth) => {
      const village = areaPiece("village", { outline, width, depth });
      const houses = scatter(village);
      expect(houses).toHaveLength(Math.floor(outlineArea(village) / 4000));
      expect(ofItems(houses, HOUSES)).toHaveLength(houses.length);
      expectScalesWithin(houses, 30, 40);
      for (const [i, house] of houses.entries()) {
        expect(insetDistance(village, house)).toBeGreaterThanOrEqual(20);
        for (const other of houses.slice(i + 1)) {
          expect(distance(house, other)).toBeGreaterThanOrEqual(45);
        }
      }
    },
  );

  it.each([
    ["oval", 80, 80],
    ["rounded-rect", 80, 80],
  ] as const)(
    "[terrain.looks#kinds] the smallest village as a %s has a house",
    (outline, width, depth) => {
      const village = areaPiece("village", { outline, width, depth });
      const houses = scatter(village);
      expect(houses).toHaveLength(1);
      expect(insetDistance(village, houses[0] as ScatterItem)).toBeGreaterThanOrEqual(20);
    },
  );

  it("[terrain.looks#kinds] an edge village of 120 × 40 mm has its house at its centre", () => {
    const houses = scatter(areaPiece("village", { outline: "half-oval", width: 120, depth: 40 }));
    expect(houses).toHaveLength(1);
    expect(houses[0]).toMatchObject({ x: 0, y: 0 });
    expectScalesWithin(houses, 30, 40);
  });

  it("[terrain.looks#kinds] a village keeps the houses that fit when not all do", () => {
    const village = areaPiece("village", { outline: "half-oval", width: 80, depth: 200 });
    const houses = scatter(village);
    expect(Math.floor(outlineArea(village) / 4000)).toBe(3);
    expect(houses).toHaveLength(2);
    for (const [i, house] of houses.entries()) {
      for (const other of houses.slice(i + 1)) {
        expect(distance(house, other)).toBeGreaterThanOrEqual(45);
      }
    }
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
