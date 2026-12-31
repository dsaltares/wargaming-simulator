import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";
import { PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { frames } from "#test/browser/view-helpers.ts";

const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";
const HOUSE_ID = "HoUSEq8_Pw3rTz-k7Ld5A";
const MODEL_NAME = "fake-model";

function model(id: string, kind: TerrainKind, x: number, facing = 0): TerrainPiece {
  return { id, kind, position: { x, y: 0 }, facing, size: { type: "model" } };
}

/** The plan bounds of everything drawn under the object, in core axes. */
function planBounds(object: Object3D) {
  object.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(object, true);
  return { x: [box.min.x, box.max.x], y: [-box.max.z, -box.min.z] };
}

/** How far the range reaches past the allowed one, and how far each end falls short of it. */
function rangeFit([min, max]: number[], [low, high]: [number, number]) {
  return {
    overflow: Math.max(low - (min ?? 0), (max ?? 0) - high, 0),
    gaps: [(min ?? 0) - low, high - (max ?? 0)],
  };
}

/** Two box parts of different sizes, side by side, as an assembled recipe would be. */
function boxParts(): Group {
  const scene = new Group();
  const wide = new Mesh(new BoxGeometry(20, 8, 10), new MeshBasicMaterial());
  wide.position.set(-10, 4, 0);
  const tall = new Mesh(new BoxGeometry(10, 12, 6), new MeshBasicMaterial());
  tall.position.set(5, 6, 1);
  scene.add(wide, tall);
  return scene;
}

/** Rejects the barn, resolves box parts for anything else, and records each request. */
function fakeModels() {
  const requests: string[] = [];
  const load: LoadModel = (kind) => {
    requests.push(kind);
    if (kind === "barn") {
      return Promise.reject(new Error("No barn model"));
    }
    const scene = boxParts();
    scene.name = MODEL_NAME;
    return Promise.resolve(scene);
  };
  return { requests, load };
}

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

const toastCount = () => document.querySelectorAll("[data-sonner-toast]").length;

describe("terrain models", () => {
  let models: ReturnType<typeof fakeModels>;

  beforeEach(async () => {
    await resetTheme();
    models = fakeModels();
    await render(<App store={createAppStore(createNewGame())} terrainModels={models.load} />);
    await sceneObject("table");
  });

  it("[terrain.models#failed] a barn whose model fails is a 203 × 127 × 30 box at the origin, with no message", async () => {
    window.__wargaming?.setGame({ ...tableWith(), terrain: [model(BARN_ID, "barn", 0)] });
    const group = await sceneObject(`terrain:${BARN_ID}`);
    await frames(2);

    const box = group.getObjectByName(PLACEHOLDER_NAME);
    expect(box).toBeInstanceOf(Mesh);
    box?.updateWorldMatrix(true, false);
    const bounds = new Box3().setFromObject(box as Object3D);
    expect(bounds.min.x).toBeCloseTo(-101.5, 3);
    expect(bounds.max.x).toBeCloseTo(101.5, 3);
    expect(-bounds.max.z).toBeCloseTo(-63.5, 3);
    expect(-bounds.min.z).toBeCloseTo(63.5, 3);
    expect(bounds.min.y).toBeCloseTo(0, 3);
    expect(bounds.max.y).toBeCloseTo(30, 3);
    expect(((box as Mesh).material as MeshStandardMaterial).color.getHexString()).toBe("a0522d");
    expect(toastCount()).toBe(0);
  });

  it("[terrain.models] a loaded model replaces the box, cut at the table edges, and each model is requested once", async () => {
    const pieces = [
      model(BARN_ID, "barn", -300),
      model(HOUSE_ID, "house", 0),
      model("HoUSE2q8_Pw3rTz-k7Ld5A", "house", 300),
    ];
    window.__wargaming?.setGame({ ...tableWith(), terrain: pieces });
    const house = await sceneObject(`terrain:${HOUSE_ID}`);

    await expect.poll(() => house.getObjectByName(MODEL_NAME)).toBeDefined();
    expect(house.getObjectByName(PLACEHOLDER_NAME)).toBeUndefined();
    const mesh = house.getObjectByName(MODEL_NAME)?.children[0] as Mesh;
    expect((mesh.material as MeshBasicMaterial).clippingPlanes).toHaveLength(4);
    window.__wargaming?.setGame({ ...tableWith(), terrain: pieces.slice(0, 2) });
    await frames(2);
    expect(models.requests.toSorted()).toEqual(["barn", "house"]);
  });

  it("[terrain.render#model-fit] a house at (100, 0) facing 900 fits x 49 to 151 and y -76 to 76, touching one range's ends", async () => {
    window.__wargaming?.setGame({ ...tableWith(), terrain: [model(HOUSE_ID, "house", 100, 900)] });
    const house = await sceneObject(`terrain:${HOUSE_ID}`);
    await expect.poll(() => house.getObjectByName(MODEL_NAME)).toBeDefined();
    await frames(1);

    const bounds = planBounds(house.getObjectByName(MODEL_NAME) as Object3D);
    const across = rangeFit(bounds.x, [49, 151]);
    const along = rangeFit(bounds.y, [-76, 76]);

    expect(across.overflow).toBeLessThan(0.01);
    expect(along.overflow).toBeLessThan(0.01);
    const touching = [across, along].filter(({ gaps }) => gaps.every((gap) => gap < 1));
    expect(touching.length).toBeGreaterThanOrEqual(1);
  });
});
