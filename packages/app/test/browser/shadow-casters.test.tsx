import type { Die } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { MAP_GROUPS, withIds } from "@wargaming/core/table-setup.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { DEPLOY_ZONE_PREFIX } from "#/renderer/deployment-layer.tsx";
import { DICE_TRAY_NAME } from "#/renderer/dice-tray-mesh.tsx";
import { MEASURE_RULER_NAME } from "#/renderer/measure-mesh.tsx";
import { GHOST_PREFIX, MOVE_LINE_NAME } from "#/renderer/move-feedback-mesh.tsx";
import { ROTATE_HANDLE_NAME } from "#/renderer/rotate-handle.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { HIGHLIGHT_PREFIX, STAND_PREFIX } from "#/renderer/stand-mesh.tsx";
import { SCATTER_PREFIX, SURFACE_NAME } from "#/renderer/terrain/flat-piece.tsx";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";
import { createTerrainModelLoader, type LoadFile } from "#/renderer/terrain/model-loader.ts";
import { TERRAIN_PICK_PREFIX } from "#/renderer/terrain/pick-proxy.tsx";
import { HILL_NAME, PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  untilStandHovered,
} from "./view-helpers.ts";

const HILL_ID = "HiLLXq8_Pw3rTz-k7Ld5A";
const STEEP_ID = "SteePq8_Pw3rTz-k7Ld5A";
const WOOD_ID = "WooDXq8_Pw3rTz-k7Ld5A";
const VILLAGE_ID = "ViLLaq8_Pw3rTz-k7Ld5A";
const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";
const OBJECTIVE_ID = "L1ooseXq8_Pw3rTz-k7L5";

type Shading = { cast: boolean; catch: boolean };
const CASTS: Shading = { cast: true, catch: true };
const CATCHES: Shading = { cast: false, catch: true };

/** Every model file is a box 1 wide, 0.5 tall and 1 deep, standing on its origin. */
const boxFile: LoadFile = () => {
  const scene = new Group();
  const box = new Mesh(new BoxGeometry(1, 0.5, 1), new MeshStandardMaterial());
  box.position.y = 0.25;
  scene.add(box);
  return Promise.resolve(scene);
};

function area(
  id: string,
  kind: TerrainPiece["kind"],
  x: number,
  y: number,
  height?: number,
): TerrainPiece {
  const size = { type: "area", outline: "oval", width: 250, depth: 200 } as const;
  return {
    id,
    kind,
    position: { x, y },
    facing: 0,
    size: height === undefined ? size : { ...size, height },
  };
}

function barnAt(x: number, y: number): TerrainPiece {
  return { id: BARN_ID, kind: "barn", position: { x, y }, facing: 0, size: { type: "model" } };
}

const OBJECTIVE: LooseToken = { id: OBJECTIVE_ID, kind: "objective", position: { x: 300, y: 0 } };

function viewScene() {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  return viewScene().getObjectByName(name) as Object3D;
}

function meshesUnder(object: Object3D, skip = (_: Object3D) => false): Mesh[] {
  const found: Mesh[] = [];
  const walk = (at: Object3D) => {
    if (skip(at)) {
      return;
    }
    if (at instanceof Mesh) {
      found.push(at);
    }
    for (const child of at.children) {
      walk(child);
    }
  };
  walk(object);
  return found;
}

function shadingOf(mesh: Object3D): Shading {
  return { cast: mesh.castShadow, catch: mesh.receiveShadow };
}

/** The shading of each mesh under the object, its pick proxy left out. */
function shadingUnder(object: Object3D, skip?: (at: Object3D) => boolean): Shading[] {
  const meshes = meshesUnder(object, skip);
  expect(meshes.length, object.name).toBeGreaterThan(0);
  return meshes.map(shadingOf);
}

/** The shading of each mesh under the named object that casts or catches shadows. */
function overlayShading(name: string): Shading[] {
  const object = viewScene().getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return shadingUnder(object).filter((each) => each.cast || each.catch);
}

const isPick = (at: Object3D) => at.name.startsWith(TERRAIN_PICK_PREFIX);

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

async function show(game: GameState, terrainModels: LoadModel): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} terrainModels={terrainModels} />);
  await mountedCamera();
  await sceneObject("table");
  return store;
}

function openBattle(game: GameState): GameState {
  const map = MAP_GROUPS[0]?.maps.find((each) => each.id === "tow-open-battle");
  if (map === undefined) {
    throw new Error("No Open Battle map");
  }
  let id = 0;
  return {
    ...game,
    deployment: withIds(map.layout(game.table), () => `zone-${id++}`.padEnd(21, "0")),
  };
}

describe("what casts and catches shadows", () => {
  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[light.casters#pieces] the table, a stand, hills, a wood's trees, a barn, a token, dice and the tray cast and catch; the forest floor only catches", async () => {
    const game = createNewGame();
    const terrain = [
      area(HILL_ID, "hill", -500, 300, 40),
      area(STEEP_ID, "steep-hill", -300, 300, 50),
      area(WOOD_ID, "wood", 0, 350),
      barnAt(-400, -300),
    ];
    const store = await show(
      { ...game, terrain, looseTokens: [OBJECTIVE] },
      createTerrainModelLoader(boxFile),
    );
    const dice: Die[] = [
      { kind: "d6", face: 1 },
      { kind: "d6", face: 6 },
    ];
    expect(store.dispatch({ type: "dice.roll", args: { dice, target: 4, seed: 1 } }).ok).toBe(true);

    const stand = await sceneObject(`${STAND_PREFIX}${game.stands[0]?.id}`);
    const wood = await sceneObject(`terrain:${WOOD_ID}`);
    await expect
      .poll(() => meshesUnder(wood).some((mesh) => mesh.name.startsWith(SCATTER_PREFIX)))
      .toBe(true);
    const barn = await sceneObject(`terrain:${BARN_ID}`);
    await expect.poll(() => barn.getObjectByName(PLACEHOLDER_NAME)).toBeUndefined();
    await frames(2);

    expect(shadingOf(viewScene().getObjectByName("table") as Object3D)).toEqual(CASTS);
    expect(shadingUnder(stand).every((each) => each.cast && each.catch)).toBe(true);
    for (const id of [HILL_ID, STEEP_ID]) {
      const hill = viewScene().getObjectByName(`terrain:${id}`) as Object3D;
      expect(shadingOf(hill.getObjectByName(HILL_NAME) as Object3D)).toEqual(CASTS);
    }
    const trees = meshesUnder(wood).filter((mesh) => mesh.name.startsWith(SCATTER_PREFIX));
    expect(trees.every((tree) => tree instanceof InstancedMesh)).toBe(true);
    expect(trees.map(shadingOf)).toEqual(trees.map(() => CASTS));
    expect(shadingOf(wood.getObjectByName(SURFACE_NAME) as Object3D)).toEqual(CATCHES);
    expect(shadingUnder(barn, isPick)).toEqual(shadingUnder(barn, isPick).map(() => CASTS));
    expect(shadingOf(await sceneObject(`loose:${OBJECTIVE_ID}`))).toEqual(CASTS);
    for (const name of ["die:0", "die:1"]) {
      expect(shadingOf(await sceneObject(name))).toEqual(CASTS);
    }
    const failed = viewScene().getObjectByName("die:0") as Mesh;
    expect(materialsOf(failed).every((material) => material.transparent)).toBe(true);
    const tray = await sceneObject(DICE_TRAY_NAME);
    expect(shadingUnder(tray)).toEqual(shadingUnder(tray).map(() => CASTS));
  });

  it("[light.casters#placeholder] the box standing in for a barn whose model fails casts and catches", async () => {
    const failing: LoadModel = () => Promise.reject(new Error("No barn model"));
    await show({ ...tableWith(), terrain: [barnAt(0, 0)] }, failing);
    const barn = await sceneObject(`terrain:${BARN_ID}`);
    await frames(2);

    const box = barn.getObjectByName(PLACEHOLDER_NAME) as Mesh;
    expect(box).toBeInstanceOf(Mesh);
    expect(shadingOf(box)).toEqual(CASTS);
  });

  it("[light.casters#overlays] a dragged stand's outline and ghost, the rotate handle, the move line and the deployment zones neither cast nor catch", async () => {
    const game = openBattle(createNewGame());
    await show(game, () => new Promise(() => undefined));
    const stand = game.stands[0];
    const view = await mountedCamera();
    await sceneObject(`${STAND_PREFIX}${stand?.id}`);
    const target = canvasElement();
    const centre = pixelOf(view, { x: 0, y: 0 });
    await userEvent.pointer({ target, coords: centre, keys: "[MouseLeft]" });
    await expect.poll(() => window.__wargaming?.getSelection().ids).toHaveLength(1);

    expect(overlayShading(ROTATE_HANDLE_NAME)).toEqual([]);

    await userEvent.pointer([
      { target, coords: centre, keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 150, y: 50 }) },
    ]);
    const ghost = `${GHOST_PREFIX}${stand?.id}`;
    await sceneObject(ghost);
    await sceneObject(MOVE_LINE_NAME);
    const zones: string[] = [];
    viewScene().traverse((object) => {
      if (object.name.startsWith(DEPLOY_ZONE_PREFIX)) {
        zones.push(object.name);
      }
    });
    expect(zones.length).toBeGreaterThan(0);
    for (const name of [`${HIGHLIGHT_PREFIX}${stand?.id}`, ghost, MOVE_LINE_NAME, ...zones]) {
      expect(overlayShading(name), name).toEqual([]);
    }
  });

  it("[light.casters#overlays] a ruler neither casts nor catches", async () => {
    const game = createNewGame();
    await show(game, () => new Promise(() => undefined));
    const view = await mountedCamera();
    await sceneObject(`${STAND_PREFIX}${game.stands[0]?.id}`);
    await untilStandHovered(view, { x: 0, y: 0 });
    await userEvent.keyboard("{KeyM}");
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: -300, y: -100 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: -100, y: -100 }) },
    ]);
    await sceneObject(MEASURE_RULER_NAME);
    expect(overlayShading(MEASURE_RULER_NAME)).toEqual([]);
  });
});

describe("shadows end where the terrain is cut", () => {
  it("[light.shadow-clip#edge] a loaded barn centred on the table's east edge, a wood and a village over it, cast only where drawn", async () => {
    const terrain = [
      barnAt(914, 0),
      area(WOOD_ID, "wood", 914, 300),
      area(VILLAGE_ID, "village", 914, -300),
      area(STEEP_ID, "steep-hill", -914, 0, 50),
    ];
    await resetTheme();
    await render(
      <App
        store={createAppStore({ ...tableWith(), terrain })}
        terrainModels={createTerrainModelLoader(boxFile)}
      />,
    );
    const barn = await sceneObject(`terrain:${BARN_ID}`);
    await expect.poll(() => barn.getObjectByName(PLACEHOLDER_NAME)).toBeUndefined();
    for (const id of [WOOD_ID, VILLAGE_ID]) {
      const piece = await sceneObject(`terrain:${id}`);
      await expect
        .poll(() => meshesUnder(piece).some((mesh) => mesh.name.startsWith(SCATTER_PREFIX)))
        .toBe(true);
    }
    await frames(2);

    const casters: Mesh[] = [];
    for (const piece of terrain) {
      const group = viewScene().getObjectByName(`terrain:${piece.id}`) as Object3D;
      casters.push(...meshesUnder(group, isPick).filter((mesh) => mesh.castShadow));
    }
    expect(casters.some((mesh) => mesh.name === HILL_NAME)).toBe(true);
    const materials = casters.flatMap(materialsOf);
    expect(materials.length).toBeGreaterThan(3);
    for (const material of materials) {
      expect(material.clippingPlanes).toHaveLength(4);
      expect(material.clipShadows).toBe(true);
    }
    const east = materials[0]?.clippingPlanes?.find((plane) => plane.normal.x < 0);
    expect(east?.distanceToPoint(new Vector3(914, 0, 0))).toBeCloseTo(0.5, 3);
  });
});
