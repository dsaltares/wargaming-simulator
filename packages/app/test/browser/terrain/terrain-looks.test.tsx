import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { edgePose } from "@wargaming/core/model/terrain-edge.ts";
import { insidePolygon } from "@wargaming/core/model/terrain-footprint.ts";
import {
  TERRAIN_KIND_IDS,
  TERRAIN_KINDS,
  type TerrainKind,
} from "@wargaming/core/model/terrain-kinds.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import {
  Box3,
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import {
  CONIFER_TREES,
  CROPS,
  DECIDUOUS_TREES,
  HOUSES,
  LILIES,
  MUSHROOMS,
  PALMS,
  PIPE_SUPPORT,
  polygonArea,
  REEDS,
  ROCK_MASSES,
  STONES,
} from "#/logic/terrain-scatter.ts";
import { oasisPool } from "#/logic/terrain-water.ts";
import { TERRAIN_BASE_COLOURS } from "#/renderer/colours.ts";
import { getScene } from "#/renderer/scene-access.ts";
import {
  DRAWING_ORDER_STEP,
  SCATTER_PREFIX,
  SURFACE_LIFT,
  SURFACE_NAME,
  WATER_NAME,
} from "#/renderer/terrain/flat-piece.tsx";
import { createTerrainModelLoader, type LoadFile } from "#/renderer/terrain/model-loader.ts";
import { TERRAIN_PICK_PREFIX } from "#/renderer/terrain/pick-proxy.tsx";
import { HILL_NAME, PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { frames } from "#test/browser/view-helpers.ts";

/** Every model file is a box 1 wide, 0.5 tall and 1 deep, standing on its origin. */
const boxFile: LoadFile = () => {
  const scene = new Group();
  const box = new Mesh(new BoxGeometry(1, 0.5, 1), new MeshStandardMaterial());
  box.position.y = 0.25;
  scene.add(box);
  return Promise.resolve(scene);
};

const PATH_LENGTH = 320;
const POST_STEP = 40;
const KINDS_OF = (type: "area" | "path" | "model") =>
  TERRAIN_KIND_IDS.filter((kind) => TERRAIN_KINDS[kind].type === type);

function idOf(kind: TerrainKind): string {
  return `${kind.replace(/[^A-Za-z]/g, "").slice(0, 8)}`.padEnd(21, "x");
}

function pieceOf(kind: TerrainKind, x: number, y: number): TerrainPiece {
  const { size } = TERRAIN_KINDS[kind];
  const base = { id: idOf(kind), kind, position: { x, y }, facing: 0 };
  if ("outline" in size) {
    return { ...base, size: { type: "area", ...size } };
  }
  if ("depth" in size) {
    return { ...base, size: { type: "model" } };
  }
  const points = [
    { x: -PATH_LENGTH / 2, y: 0 },
    { x: PATH_LENGTH / 2, y: 0 },
  ];
  return { ...base, size: { type: "path", width: size.width, points } };
}

const isHill = (kind: TerrainKind) => TERRAIN_KINDS[kind].category === "hill";
// The hills stand apart, so every other piece lies on the table's flat top.
const HILLS = KINDS_OF("area")
  .filter(isHill)
  .map((kind, i) => pieceOf(kind, -600 + 450 * i, -400));
const AREAS = [
  ...HILLS,
  ...KINDS_OF("area")
    .filter((kind) => !isHill(kind))
    .map((kind, i) => pieceOf(kind, -650 + 260 * (i % 6), i < 6 ? 350 : 50)),
];
const PATHS = KINDS_OF("path").map((kind, i) =>
  pieceOf(kind, -450 + 450 * (i % 3), i < 3 ? 0 : 200),
);
const MODELS = KINDS_OF("model").map((kind, i) =>
  pieceOf(kind, -700 + 350 * (i % 5), -80 - 140 * Math.floor(i / 5)),
);

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function pieceGroup(piece: TerrainPiece): Promise<Object3D> {
  return sceneObject(`terrain:${piece.id}`);
}

/** The scattered items' meshes over the pieces, by item. */
function builtMeshes(pieces: readonly TerrainPiece[], items: readonly string[]): InstancedMesh[] {
  const meshes: InstancedMesh[] = [];
  for (const piece of pieces) {
    getScene()
      ?.getObjectByName(`terrain:${piece.id}`)
      ?.traverse((object) => {
        if (
          object instanceof InstancedMesh &&
          items.includes(object.name.slice(SCATTER_PREFIX.length))
        ) {
          meshes.push(object);
        }
      });
  }
  return meshes;
}

function bounds(object: Object3D): Box3 {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object, true);
}

/**
 * Each drawn copy of the items: its bounds and plan centre in core axes, and its size before
 * it is turned (x across, y up, z along).
 */
function drawnItems(group: Object3D, items: readonly string[]) {
  const found: { bounds: Box3; x: number; y: number; size: Vector3 }[] = [];
  group.traverse((object) => {
    if (!(object instanceof InstancedMesh)) {
      return;
    }
    if (!items.includes(object.name.slice(SCATTER_PREFIX.length))) {
      return;
    }
    object.updateWorldMatrix(true, false);
    object.geometry.computeBoundingBox();
    const local = object.geometry.boundingBox ?? new Box3();
    for (let i = 0; i < object.count; i++) {
      const matrix = new Matrix4();
      object.getMatrixAt(i, matrix);
      const placed = object.matrixWorld.clone().multiply(matrix);
      const world = local.clone().applyMatrix4(placed);
      const centre = world.getCenter(new Vector3());
      const scale = new Vector3();
      placed.decompose(new Vector3(), new Quaternion(), scale);
      const size = local.getSize(new Vector3()).multiply(scale);
      found.push({ bounds: world, x: centre.x, y: -centre.z, size });
    }
  });
  return found;
}

function heights(group: Object3D, items: readonly string[]): number[] {
  return drawnItems(group, items).map(({ size }) => size.y);
}

function outlineArea(piece: TerrainPiece): number {
  return piece.size.type === "area" ? polygonArea(outlinePolygon(piece.size)) : 0;
}

/** One item per `mm2` of outline, at least one. */
function countPer(piece: TerrainPiece, mm2: number): number {
  return Math.max(1, Math.floor(outlineArea(piece) / mm2));
}

function expectWithin(values: number[], min: number, max: number, what: string): void {
  expect(values.length, what).toBeGreaterThan(0);
  for (const value of values) {
    expect(value, what).toBeGreaterThanOrEqual(min - 1e-6);
    expect(value, what).toBeLessThanOrEqual(max + 1e-6);
  }
}

function drawnSpan(group: Object3D, name: string): Vector3 {
  const object = group.getObjectByName(name);
  expect(object, name).toBeInstanceOf(Mesh);
  return bounds(object as Object3D).getSize(new Vector3());
}

const pieceOfKind = (pieces: TerrainPiece[], kind: TerrainKind) =>
  pieces.find((candidate) => candidate.kind === kind) as TerrainPiece;

const TREES = [...DECIDUOUS_TREES, ...CONIFER_TREES];

async function drawn(terrain: TerrainPiece[], ready: () => boolean): Promise<void> {
  window.__wargaming?.setGame({ ...tableWith(), terrain });
  for (const each of terrain) {
    await pieceGroup(each);
  }
  await expect.poll(ready, { timeout: 10_000 }).toBe(true);
  await frames(1);
}

function itemCount(each: TerrainPiece, items: readonly string[]): number {
  const group = getScene()?.getObjectByName(`terrain:${each.id}`);
  return group === undefined ? 0 : drawnItems(group, items).length;
}

async function expectHill(hill: TerrainPiece): Promise<void> {
  if (hill.size.type !== "area") {
    throw new Error(`${hill.kind} is not an area`);
  }
  const { width, depth, height = 0 } = hill.size;
  const mesh = (await pieceGroup(hill)).getObjectByName(HILL_NAME) as Mesh;
  const box = bounds(mesh);
  expect(box.max.y, hill.kind).toBeCloseTo(height, 1);
  expect(box.min.y, hill.kind).toBeCloseTo(0, 1);
  expect(box.max.x - box.min.x, hill.kind).toBeCloseTo(width, 0);
  expect(box.max.z - box.min.z, hill.kind).toBeCloseTo(depth, 0);
  const position = mesh.geometry.getAttribute("position");
  const top = Array.from({ length: position.count }, (_, i) => position.getY(i));
  expect(top.filter((h) => Math.abs(h - height) < 1e-6).length, "flat top").toBeGreaterThan(100);
  expect(top.filter((h) => h > 0.5 && h < height - 0.5).length, "sloped sides").toBeGreaterThan(
    100,
  );
  const table = getScene()?.getObjectByName("table") as Mesh;
  const tableTop = (table.material as MeshStandardMaterial[])[2] as MeshStandardMaterial;
  const hillMaterial = (
    Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  ) as MeshStandardMaterial;
  expect(hillMaterial.color.getHex()).toBe(tableTop.color.getHex());
  expect(hillMaterial.map?.name).toBe(tableTop.map?.name);
}

/** The surface spans the outline, the water `bank` mm inside it on each side. */
async function expectWater(each: TerrainPiece, across: "x" | "z", width: number) {
  const group = await pieceGroup(each);
  const surface = drawnSpan(group, SURFACE_NAME);
  const water = drawnSpan(group, WATER_NAME);
  expect(surface[across], each.kind).toBeCloseTo(width, 0);
  expect(water[across], each.kind).toBeCloseTo(width - 10, 0);
}

/** The model's drawn plan bounds, without its pick proxy, in core axes. */
function modelPlan(group: Object3D) {
  const model = group.children.find((child) => !child.name.startsWith(TERRAIN_PICK_PREFIX));
  const box = bounds(model as Object3D);
  return { x: [box.min.x, box.max.x], y: [-box.max.z, -box.min.z] };
}

function expectFitted(each: TerrainPiece, group: Object3D): void {
  const { size } = TERRAIN_KINDS[each.kind] as { size: { width: number; depth: number } };
  const plan = modelPlan(group);
  const allowed = [
    [each.position.x - size.width / 2, each.position.x + size.width / 2],
    [each.position.y - size.depth / 2, each.position.y + size.depth / 2],
  ];
  const fits = [plan.x, plan.y].map(([min = 0, max = 0], axis) => {
    const [low = 0, high = 0] = allowed[axis] ?? [];
    expect(min, `${each.kind} axis ${axis}`).toBeGreaterThan(low - 0.01);
    expect(max, `${each.kind} axis ${axis}`).toBeLessThan(high + 0.01);
    return min - low < 1 && high - max < 1;
  });
  expect(fits.some(Boolean), `${each.kind} touches its footprint`).toBe(true);
}

const TRIUMPH_KINDS: [TerrainKind, number | undefined][] = [
  ["steep-hill", 51],
  ["wooded-hill", 38],
  ["marsh", undefined],
  ["dunes", undefined],
];

/** Each kind as an oval near the back and as a half oval near the front. */
const TRIUMPH_PIECES: TerrainPiece[] = TRIUMPH_KINDS.flatMap(([kind, height], i) =>
  (["oval", "half-oval"] as const).map((outline) => {
    const depth = outline === "oval" ? 203 : 127;
    return {
      id: `${idOf(kind).slice(0, 12)}${outline.slice(0, 4)}`.padEnd(21, "x"),
      kind,
      position: { x: -600 + 400 * i, y: outline === "oval" ? 300 : -300 },
      facing: 0,
      size: {
        type: "area" as const,
        outline,
        width: 254,
        depth,
        ...(height === undefined ? {} : { height }),
      },
    };
  }),
);

const ofKind = (kind: TerrainKind) => TRIUMPH_PIECES.filter((each) => each.kind === kind);

/** The count each piece should show of its items, and the items it counts. */
function expectedItems(piece: TerrainPiece): [readonly string[], number] {
  switch (piece.kind) {
    case "steep-hill":
      return [STONES, countPer(piece, 1500)];
    case "wooded-hill":
      return [TREES, countPer(piece, 2500)];
    case "marsh":
      return [["marsh-pool", ...REEDS], countPer(piece, 1000)];
    default:
      return [["dune"], countPer(piece, 2000)];
  }
}

/** Each copy's base stands on the ground under its centre, the piece's hill included. */
function expectStanding(piece: TerrainPiece, items: readonly string[], what: string) {
  const group = getScene()?.getObjectByName(`terrain:${piece.id}`) as Object3D;
  const copies = drawnItems(group, items);
  expect(copies.length, what).toBeGreaterThan(0);
  for (const { bounds: box, x, y } of copies) {
    expect(box.min.y, `${what} at ${x}, ${y}`).toBeCloseTo(groundHeight([piece], { x, y }), 0);
  }
  return copies;
}

async function expectSteepHill(hill: TerrainPiece) {
  const mesh = (await pieceGroup(hill)).getObjectByName(HILL_NAME) as Mesh;
  const [top, sides] = mesh.material as MeshStandardMaterial[];
  expect(sides?.color.getHexString()).toBe(TERRAIN_BASE_COLOURS.bareRock.slice(1));
  expect(top?.color.getHex()).not.toBe(sides?.color.getHex());
  const [topGroup, sidesGroup] = mesh.geometry.groups;
  expect(topGroup?.count, "flat top triangles").toBeGreaterThan(100);
  expect(sidesGroup?.count, "rock side triangles").toBeGreaterThan(100);
  const stones = expectStanding(hill, STONES, "stones");
  expectWithin(
    stones.map(({ size }) => Math.max(size.x, size.z)),
    3,
    10,
    "stones across",
  );
  for (const { x, y } of stones) {
    const height = groundHeight([hill], { x, y });
    expect(height, "a stone on the sides").toBeGreaterThan(0);
    expect(height, "a stone on the sides").toBeLessThan(51);
  }
}

async function expectMarsh(marsh: TerrainPiece, index: number) {
  const group = await pieceGroup(marsh);
  const surface = group.getObjectByName(SURFACE_NAME) as Mesh;
  const base = surface.material as MeshStandardMaterial;
  expect(base.color.getHexString()).toBe(TERRAIN_BASE_COLOURS.marshMud.slice(1));
  expectWithin(heights(group, REEDS), 10, 25, "reeds");
  const surfaceLift = SURFACE_LIFT + DRAWING_ORDER_STEP * index;
  const pools = drawnItems(group, ["marsh-pool"]);
  expect(pools.length, "pools").toBeGreaterThan(0);
  for (const { bounds: box } of pools) {
    expect(box.max.y, "a pool over the base").toBeGreaterThan(surfaceLift);
    expect(box.max.y, "a pool under the next surface").toBeLessThan(
      surfaceLift + DRAWING_ORDER_STEP,
    );
  }
  for (const { bounds: box } of drawnItems(group, LILIES)) {
    expect(box.min.y, "a lily on its pool").toBeCloseTo(pools[0]?.bounds.max.y ?? 0, 3);
  }
}

function areaOf(
  kind: TerrainKind,
  position: { x: number; y: number },
  outline: "oval" | "rounded-rect" | "half-oval" | "shore",
  [width, depth]: [number, number],
  facing = 0,
): TerrainPiece {
  const id = `${kind.slice(0, 6)}${outline.slice(0, 4)}${width}${depth}`.padEnd(21, "x");
  return { id, kind, position, facing, size: { type: "area", outline, width, depth } };
}

const TABLE = tableWith().table;
const COAST_SIZE: [number, number] = [600, 80];
const COAST = areaOf(
  "coast",
  edgePose(TABLE, "near", { depth: COAST_SIZE[1] }, 0).position,
  "shore",
  COAST_SIZE,
);
const OASES = [
  areaOf("oasis", { x: -650, y: 300 }, "oval", [203, 152]),
  areaOf("oasis", { x: -350, y: 300 }, "half-oval", [254, 127]),
];
const VILLAGES = [
  areaOf("village", { x: 0, y: 300 }, "rounded-rect", [254, 203]),
  areaOf("village", { x: 250, y: 300 }, "oval", [80, 80]),
  areaOf("village", { x: 450, y: 300 }, "half-oval", [120, 40]),
];

function baseColour(group: Object3D): string {
  const surface = group.getObjectByName(SURFACE_NAME) as Mesh;
  return `#${(surface.material as MeshStandardMaterial).color.getHexString()}`;
}

async function expectOasis(oasis: TerrainPiece) {
  const group = await pieceGroup(oasis);
  const size = oasis.size as { width: number; depth: number } & TerrainPiece["size"];
  expect(baseColour(group)).toBe(TERRAIN_BASE_COLOURS.sand);
  expect(drawnSpan(group, WATER_NAME).x, "pool").toBeCloseTo(size.width * 0.45, 0);
  const palms = expectStanding(oasis, PALMS, "palms");
  expectWithin(
    palms.map(({ size: drawnSize }) => drawnSize.y),
    40,
    70,
    "palm heights",
  );
  const pool = oasisPool(oasis.size as Parameters<typeof oasisPool>[0]);
  for (const { x, y } of palms) {
    const local = { x: x - oasis.position.x, y: y - oasis.position.y };
    expect(insidePolygon(pool, local), `a palm at ${x}, ${y} out of the pool`).toBe(false);
  }
}

async function expectVillage(village: TerrainPiece) {
  const group = await pieceGroup(village);
  expect(baseColour(group)).toBe(TERRAIN_BASE_COLOURS.packedEarth);
  const houses = expectStanding(village, HOUSES, "houses");
  expectWithin(
    houses.map(({ size }) => Math.max(size.x, size.z)),
    30,
    40,
    "house widths",
  );
  for (const [i, house] of houses.entries()) {
    for (const other of houses.slice(i + 1)) {
      expect(Math.hypot(house.x - other.x, house.y - other.y)).toBeGreaterThanOrEqual(45);
    }
  }
}

describe("what each kind looks like", () => {
  beforeEach(async () => {
    await resetTheme();
    const terrainModels = createTerrainModelLoader(boxFile);
    await render(<App store={createAppStore(createNewGame())} terrainModels={terrainModels} />);
    await sceneObject("table");
  });

  it("[terrain.looks#kinds] each area: the hill's mat, and every base with its items", async () => {
    const wood = pieceOfKind(AREAS, "wood");
    const rough = pieceOfKind(AREAS, "rough");
    const grove = pieceOfKind(AREAS, "mushroom-grove");
    await drawn(
      AREAS,
      () =>
        itemCount(wood, TREES) === countPer(wood, 2500) &&
        itemCount(rough, STONES) === countPer(rough, 1500) &&
        itemCount(grove, MUSHROOMS) === countPer(grove, 3000) &&
        itemCount(pieceOfKind(AREAS, "rocks"), ROCK_MASSES) > 0 &&
        itemCount(pieceOfKind(AREAS, "field"), CROPS) > 0,
    );

    for (const hill of HILLS) {
      await expectHill(hill);
    }
    for (const each of AREAS.filter(({ kind }) => !isHill(kind))) {
      expect((await pieceGroup(each)).getObjectByName(SURFACE_NAME), each.kind).toBeDefined();
    }
    const woodGroup = await pieceGroup(wood);
    expectWithin(heights(woodGroup, TREES), 40, 70, "tree heights");
    expect(heights(woodGroup, DECIDUOUS_TREES).length, "deciduous").toBeGreaterThan(0);
    expect(heights(woodGroup, CONIFER_TREES).length, "conifers").toBeGreaterThan(0);
    const stones = drawnItems(await pieceGroup(rough), STONES);
    const across = stones.map(({ size }) => Math.max(size.x, size.z));
    expectWithin(across, 3, 10, "stones across");
    expectWithin(
      heights(await pieceGroup(pieceOfKind(AREAS, "rocks")), ROCK_MASSES),
      20,
      60,
      "rocks",
    );
    expectWithin(heights(await pieceGroup(grove), MUSHROOMS), 30, 80, "mushrooms");
    const field = pieceOfKind(AREAS, "field");
    const rows = new Set(
      drawnItems(await pieceGroup(field), CROPS).map(({ x }) => Math.round(x - field.position.x)),
    );
    expect(rows.size).toBeGreaterThan(5);
    for (const row of rows) {
      expect(Math.abs(row % 15), `crop row at ${row}`).toBe(0);
    }
    await expectWater(pieceOfKind(AREAS, "pond"), "x", 203);
  });

  it("[terrain.looks#kinds] each path: water with banks, a road strip, fences, hedges, walls and pipes", async () => {
    const fence = pieceOfKind(PATHS, "fence");
    await drawn(
      PATHS,
      () =>
        itemCount(fence, ["fence-post"]) === PATH_LENGTH / POST_STEP + 1 &&
        itemCount(pieceOfKind(PATHS, "pipeline"), [PIPE_SUPPORT]) > 0,
    );

    await expectWater(pieceOfKind(PATHS, "river"), "z", 102);
    expect(drawnSpan(await pieceGroup(pieceOfKind(PATHS, "road")), SURFACE_NAME).z).toBeCloseTo(
      51,
      0,
    );
    const fenceGroup = await pieceGroup(fence);
    expectWithin(heights(fenceGroup, ["fence-post"]), 25, 25, "fence posts");
    const posts = drawnItems(fenceGroup, ["fence-post"])
      .map(({ x }) => x)
      .toSorted((a, b) => a - b);
    for (const [i, x] of posts.slice(1).entries()) {
      expect(x - (posts[i] ?? 0)).toBeCloseTo(POST_STEP, 3);
    }
    expect(drawnItems(fenceGroup, ["fence-rails"]).length).toBe(PATH_LENGTH / POST_STEP);
    const built = ["fence-post", "fence-rails", "hedge", "stone-wall", "pipeline-pipes"];
    const meshes = builtMeshes(PATHS, built);
    expect(meshes).toHaveLength(built.length);
    for (const mesh of meshes) {
      expect(Array.isArray(mesh.material), `${mesh.name} has a single material`).toBe(false);
    }
    const tops: [TerrainKind, number][] = [
      ["fence", 25],
      ["hedge", 30],
      ["stone-wall", 20],
      ["pipeline", 30],
    ];
    for (const [kind, top] of tops) {
      const items = [
        "fence-post",
        "fence-rails",
        "hedge",
        "stone-wall",
        "pipeline-pipes",
        PIPE_SUPPORT,
      ];
      const drawnTops = drawnItems(await pieceGroup(pieceOfKind(PATHS, kind)), items).map(
        ({ bounds: box }) => box.max.y,
      );
      expect(Math.max(...drawnTops), kind).toBeCloseTo(top, 1);
    }
  });

  it("[terrain.looks#kinds] every model kind is its model, fitted to its footprint", async () => {
    await drawn(MODELS, () =>
      MODELS.every(
        (each) =>
          getScene()?.getObjectByName(`terrain:${each.id}`)?.getObjectByName(PLACEHOLDER_NAME) ===
          undefined,
      ),
    );

    for (const each of MODELS) {
      const group = await pieceGroup(each);
      expect(group.getObjectByName(PLACEHOLDER_NAME), each.kind).toBeUndefined();
      expectFitted(each, group);
    }
  });

  it("[terrain.looks#kinds] steep and wooded hills, marshes and dunes, as ovals and half ovals", async () => {
    await drawn(TRIUMPH_PIECES, () =>
      TRIUMPH_PIECES.every((each) => {
        const [items, count] = expectedItems(each);
        return itemCount(each, items) === count;
      }),
    );

    for (const hill of ofKind("steep-hill")) {
      await expectHill(hill);
      await expectSteepHill(hill);
    }
    for (const hill of ofKind("wooded-hill")) {
      await expectHill(hill);
      const trees = expectStanding(hill, TREES, "trees");
      expectWithin(
        trees.map(({ size }) => size.y),
        40,
        70,
        "tree heights",
      );
      const onHill = trees.filter(({ x, y }) => groundHeight([hill], { x, y }) > 0);
      expect(onHill, "trees on the slope and top").toHaveLength(trees.length);
    }
    for (const marsh of ofKind("marsh")) {
      await expectMarsh(marsh, TRIUMPH_PIECES.indexOf(marsh));
    }
    for (const dunes of ofKind("dunes")) {
      const group = await pieceGroup(dunes);
      const base = (group.getObjectByName(SURFACE_NAME) as Mesh).material as MeshStandardMaterial;
      expect(base.color.getHexString()).toBe(TERRAIN_BASE_COLOURS.sand.slice(1));
      expectWithin(heights(group, ["dune"]), 5, 12, "dune heights");
    }
  });
  it("[terrain.looks#kinds] oases, villages and a coast on the table's edge", async () => {
    await drawn(
      [...OASES, ...VILLAGES, COAST],
      () =>
        OASES.every((each) => itemCount(each, PALMS) === countPer(each, 2000)) &&
        VILLAGES.every((each) => itemCount(each, HOUSES) === countPer(each, 4000)),
    );

    for (const oasis of OASES) {
      await expectOasis(oasis);
    }
    for (const village of VILLAGES) {
      await expectVillage(village);
    }
    const coast = await pieceGroup(COAST);
    expect(baseColour(coast)).toBe(TERRAIN_BASE_COLOURS.sand);
    const sand = bounds(coast.getObjectByName(SURFACE_NAME) as Object3D);
    const water = bounds(coast.getObjectByName(WATER_NAME) as Object3D);
    expect(water.min.x, "water to the left end").toBeCloseTo(sand.min.x, 3);
    expect(water.max.x, "water to the right end").toBeCloseTo(sand.max.x, 3);
    expect(water.max.z, "water to the table's edge").toBeCloseTo(sand.max.z, 3);
    expect(sand.max.z, "the flat side on the edge").toBeGreaterThanOrEqual(TABLE.depth / 2);
    expect(water.min.z - sand.min.z, "a sand bank along the shore").toBeGreaterThan(4);
  });
});
