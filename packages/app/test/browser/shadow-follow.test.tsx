import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { BoxGeometry, type Camera, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { SHADOW_MAP_SIZE } from "#/renderer/lighting/scene-lighting.tsx";
import { getScene, getViewRenderer } from "#/renderer/scene-access.ts";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";
import { PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";
const MODEL_NAME = "fake-barn";
const TOLERANCE_MM = 2;

type TablePoint = { x: number; y: number };

const barn: TerrainPiece = {
  id: BARN_ID,
  kind: "barn",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "model" },
};

/** A barn's model that arrives when the test lets it. */
function heldModel() {
  const held: { arrive?: () => void } = {};
  const load: LoadModel = () =>
    new Promise((resolve) => {
      held.arrive = () => {
        const model = new Group();
        model.name = MODEL_NAME;
        model.add(new Mesh(new BoxGeometry(20, 8, 10), new MeshStandardMaterial()));
        resolve(model);
      };
    });
  return { held, load };
}

/** Where the named object is drawn, as a table point, or undefined when it isn't in the scene. */
function drawnAt(name: string): TablePoint | undefined {
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    return undefined;
  }
  const at = new Vector3().setFromMatrixPosition(object.matrixWorld);
  return { x: at.x, y: -at.z };
}

function near(point: TablePoint | undefined, expected: TablePoint): boolean {
  return (
    point !== undefined &&
    Math.abs(point.x - expected.x) <= TOLERANCE_MM &&
    Math.abs(point.y - expected.y) <= TOLERANCE_MM
  );
}

type Frame<T> = { drewShadows: boolean; seen: T };

/** Each frame drawn from now on: whether it drew the shadows, and what `probe` saw in it. */
function watchFrames<T>(probe: () => T) {
  const renderer = getViewRenderer();
  if (renderer === null) {
    throw new Error("No renderer mounted");
  }
  const { shadowMap } = renderer;
  const drawShadows = shadowMap.render;
  const drawn: Frame<T>[] = [];
  shadowMap.render = (lights, scene, camera) => {
    drawn.push({ drewShadows: shadowMap.needsUpdate, seen: probe() });
    drawShadows.call(shadowMap, lights, scene, camera);
  };
  return { drawn, stop: () => Object.assign(shadowMap, { render: drawShadows }) };
}

/** The first frame `probe` saw a match in, once there is one. */
async function firstFrameWhere<T>(drawn: Frame<T>[], match: (seen: T) => boolean) {
  await expect.poll(() => drawn.some(({ seen }) => match(seen))).toBe(true);
  return drawn.find(({ seen }) => match(seen));
}

describe("shadows follow what casts them", () => {
  let store: AppStore;
  let camera: CameraStore;
  let stop: () => void = () => undefined;

  async function show(game: GameState, terrainModels?: LoadModel): Promise<Camera> {
    await resetTheme();
    store = createAppStore(game);
    camera = createCameraStore();
    await render(
      <App
        store={store}
        camera={camera}
        shadowMapSize={SHADOW_MAP_SIZE}
        terrainModels={terrainModels ?? (() => new Promise(() => undefined))}
      />,
    );
    const view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName("table")).toBeTruthy();
    return view;
  }

  function watch<T>(probe: () => T) {
    const watched = watchFrames(probe);
    stop = watched.stop;
    return watched.drawn;
  }

  afterEach(async () => {
    stop();
    stop = () => undefined;
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[light.shadow-follow#drag] a stand dragged to (150, 50), button held, has its shadows drawn in that frame", async () => {
    const view = await show(createNewGame());
    const id = store.getState().stands[0]?.id;
    const name = `stand:${id}`;
    await expect.poll(() => getScene()?.getObjectByName(name)).toBeTruthy();
    expect(getViewRenderer()?.shadowMap.autoUpdate).toBe(false);
    const drawn = watch(() => drawnAt(name));

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 150, y: 50 }) },
    ]);

    const frame = await firstFrameWhere(drawn, (at) => near(at, { x: 150, y: 50 }));
    expect(frame?.drewShadows).toBe(true);
    expect(store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[light.shadow-follow#undo] undoing a barn's move to (300, 0) draws its shadows at (0, 0) in the next frame", async () => {
    await show({ ...tableWith(), terrain: [barn] });
    store.dispatch({ type: "terrain.move", args: { terrainIds: [BARN_ID], by: { x: 300, y: 0 } } });
    const name = PLACEHOLDER_NAME;
    await expect.poll(() => near(drawnAt(name), { x: 300, y: 0 })).toBe(true);
    await frames(2);
    const drawn = watch(() => drawnAt(name));

    store.undo();

    const frame = await firstFrameWhere(drawn, (at) => near(at, { x: 0, y: 0 }));
    expect(frame?.drewShadows).toBe(true);
    expect(drawn[0]?.seen).toEqual(frame?.seen);
  });

  it("[light.shadow-follow#model] a barn's model that finishes loading has its shadows drawn in the frame that first draws it", async () => {
    const model = heldModel();
    await show({ ...tableWith(), terrain: [barn] }, model.load);
    await expect.poll(() => getScene()?.getObjectByName(PLACEHOLDER_NAME)).toBeTruthy();
    await expect.poll(() => model.held.arrive).toBeDefined();
    await frames(2);
    const drawn = watch(() => getScene()?.getObjectByName(MODEL_NAME) !== undefined);

    model.held.arrive?.();

    const frame = await firstFrameWhere(drawn, (modelDrawn) => modelDrawn);
    expect(frame?.drewShadows).toBe(true);
    const mesh = getScene()?.getObjectByName(MODEL_NAME)?.children[0];
    expect(mesh?.castShadow).toBe(true);
  });

  it("[light.shadow-follow#camera] panning the camera for 10 frames over a barn at rest draws no shadows", async () => {
    await show({ ...tableWith(), terrain: [barn] });
    await expect.poll(() => getScene()?.getObjectByName(PLACEHOLDER_NAME)).toBeTruthy();
    await frames(3);
    const drawn = watch(() => camera.getParams().focus);

    const start = camera.getParams();
    for (let step = 1; step <= 10; step += 1) {
      camera.setParams({ ...start, focus: { x: start.focus.x + step * 10, y: start.focus.y } });
      await frames(1);
    }

    await expect.poll(() => drawn.length).toBeGreaterThanOrEqual(10);
    expect(new Set(drawn.map(({ seen }) => seen.x)).size).toBeGreaterThanOrEqual(10);
    expect(drawn.filter(({ drewShadows }) => drewShadows)).toEqual([]);
  });

  it("[light.shadow-follow] selecting a stand draws no shadows, and deleting it draws them in the frame it is gone", async () => {
    const view = await show(createNewGame());
    const name = `stand:${store.getState().stands[0]?.id}`;
    await expect.poll(() => getScene()?.getObjectByName(name)).toBeTruthy();
    await frames(2);
    const drawn = watch(() => getScene()?.getObjectByName(name) !== undefined);

    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => window.__wargaming?.getSelection().ids).toHaveLength(1);
    await frames(2);
    expect(drawn.filter(({ drewShadows }) => drewShadows)).toEqual([]);

    await userEvent.keyboard("{Delete}");

    const frame = await firstFrameWhere(drawn, (standDrawn) => !standDrawn);
    expect(frame?.drewShadows).toBe(true);
  });
});
