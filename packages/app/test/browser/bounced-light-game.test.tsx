import { invalidate } from "@react-three/fiber";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Object3D, Scene } from "three";
import { Vector3 } from "three";
import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { ProbeGrid } from "#/logic/probe-grid.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import type { BouncedLightSettings } from "#/renderer/lighting/bounce-edge.ts";
import { BOUNCED_LIGHT_NAME } from "#/renderer/lighting/bounced-light.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { frames, mountedCamera } from "./view-helpers.ts";

const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";
const QUIET_MS = 300;
const FINISHED_TIMEOUT_MS = 20_000;
const SMALL_SHADOW_MAP = 512;

const barn: TerrainPiece = {
  id: BARN_ID,
  kind: "barn",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "model" },
};

/** A grid over the table with `along` probes on each side and 2 layers: tiny next to the game's. */
function tinyGrid(along: number): BouncedLightSettings {
  return {
    grid: (table, tallest): ProbeGrid => ({
      centre: { x: 0, y: 0, z: Math.max(50, tallest / 2) },
      size: { x: table.width, y: table.depth, z: Math.max(100, tallest) },
      probes: { x: along, y: along, z: 2 },
    }),
  };
}

function viewScene(): Scene {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

const gridInUse = (): Object3D | undefined => viewScene().getObjectByName(BOUNCED_LIGHT_NAME);

const toastCount = () => document.querySelectorAll("[data-sonner-toast]").length;

function placeholderX(): number | undefined {
  const object = viewScene().getObjectByName(PLACEHOLDER_NAME);
  return object === undefined
    ? undefined
    : new Vector3().setFromMatrixPosition(object.matrixWorld).x;
}

type Bake = {
  at: number;
  start: number;
  count: number;
  inUse: Object3D | undefined;
  barnX?: number;
};

/** Every range of probes worked out from now on, with when and what the scene showed then. */
function watchBakes(onBake: (bake: Bake) => void = () => undefined) {
  const bakes: Bake[] = [];
  const bake = LightProbeGridWebGL.prototype.bake;
  vi.spyOn(LightProbeGridWebGL.prototype, "bake").mockImplementation(function (
    this: LightProbeGridWebGL,
    renderer,
    scene,
    options,
  ) {
    const seen = {
      at: performance.now(),
      start: options?.start ?? 0,
      count: options?.count ?? 0,
      inUse: gridInUse(),
      barnX: placeholderX(),
    };
    bakes.push(seen);
    onBake(seen);
    bake.call(this, renderer, scene, options);
  });
  return bakes;
}

type Frame = { cameraX: number; bakes: number; environment?: string; grid: boolean };

/** Each frame drawn on screen from now on: the camera, the probes worked out before it, the light. */
function watchFrames(bakes: readonly Bake[]) {
  const scene = viewScene();
  const drawn: Frame[] = [];
  let counted = bakes.length;
  scene.onBeforeRender = (_renderer, _scene, camera, renderTarget) => {
    if (renderTarget === null) {
      drawn.push({
        cameraX: camera.position.x,
        bakes: bakes.length - counted,
        environment: scene.environment?.name,
        grid: gridInUse() !== undefined,
      });
      counted = bakes.length;
    }
  };
  return drawn;
}

describe("bounced light in the game", () => {
  let store: AppStore;
  let camera: CameraStore;

  async function show(game: GameState, settings: BouncedLightSettings = tinyGrid(2)) {
    await resetTheme();
    store = createAppStore(game);
    camera = createCameraStore();
    const screen = await render(
      <App
        store={store}
        camera={camera}
        enableAdvancedLighting
        shadowMapSize={SMALL_SHADOW_MAP}
        bouncedLight={settings}
        terrainModels={() => new Promise(() => undefined)}
      />,
    );
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName("table")).toBeTruthy();
    return screen;
  }

  async function finished(): Promise<Object3D> {
    await expect.poll(gridInUse, { timeout: FINISHED_TIMEOUT_MS }).toBeDefined();
    await frames(2);
    return gridInUse() as Object3D;
  }

  afterEach(() => {
    const scene = getScene();
    if (scene !== null) {
      scene.onBeforeRender = () => undefined;
    }
    vi.restoreAllMocks();
  });

  it("[light.bounce#first] a game with a barn is first drawn in the sun's and the sky's light, with no message", async () => {
    const bakes = watchBakes();
    await show({ ...tableWith(), terrain: [barn] });

    expect(viewScene().environment?.name).toBe("sky-light:grass");
    expect(viewScene().getObjectByName("sun")?.visible).toBe(true);
    expect(viewScene().getObjectByName(PLACEHOLDER_NAME)).toBeDefined();
    expect(gridInUse()).toBeUndefined();
    expect(toastCount()).toBe(0);

    await finished();
    expect(bakes.length).toBeGreaterThan(0);
    expect(viewScene().environment).toBe(null);
    expect(toastCount()).toBe(0);
  });

  it("[light.bounce-update#terrain] moving a barn works nothing out for 300 ms, keeps the old light until the new one, worked out with the barn moved", async () => {
    await show({ ...tableWith(), terrain: [barn] });
    const earlier = await finished();
    const bakes = watchBakes();

    const movedAt = performance.now();
    store.dispatch({ type: "terrain.move", args: { terrainIds: [BARN_ID], by: { x: 300, y: 0 } } });

    await expect.poll(gridInUse, { timeout: FINISHED_TIMEOUT_MS }).not.toBe(earlier);
    expect(gridInUse()).toBeDefined();
    expect(bakes.length).toBeGreaterThan(0);
    for (const bake of bakes) {
      expect(bake.at - movedAt).toBeGreaterThanOrEqual(QUIET_MS);
      expect(bake.inUse).toBe(earlier);
      expect(bake.barnX).toBeCloseTo(300, 0);
    }
  });

  it("[light.bounce-update#pause] panning the camera for 10 frames works nothing out in them, and the work goes on from where it was", async () => {
    const watched: { drawn: Frame[] } = { drawn: [] };
    const pan = () => {
      const { focus, ...rest } = camera.getParams();
      camera.setParams({ ...rest, focus: { x: focus.x + 10, y: focus.y } });
    };
    const bakes = watchBakes((bake) => {
      if (bake.start === 0) {
        watched.drawn = watchFrames(bakes);
        pan();
      }
    });
    await show({ ...tableWith(), terrain: [barn] }, tinyGrid(4));

    await expect.poll(() => bakes.length, { timeout: FINISHED_TIMEOUT_MS }).toBeGreaterThan(0);
    for (let step = 2; step <= 10; step += 1) {
      pan();
      await frames(1);
    }

    await finished();
    const { drawn } = watched;
    const moving = drawn.filter((frame, index) => frame.cameraX !== drawn[index - 1]?.cameraX);
    expect(moving.length).toBeGreaterThanOrEqual(10);
    expect(moving.slice(1).filter((frame) => frame.bakes > 0)).toEqual([]);
    bakes.forEach((bake, index) => {
      const previous = bakes[index - 1];
      expect(bake.start).toBe(previous === undefined ? 0 : previous.start + previous.count);
    });
    const last = bakes.at(-1);
    expect((last?.start ?? 0) + (last?.count ?? 0)).toBe(4 * 4 * 2);
  });

  it("[light.bounce-update#stands] a units.move and 1000 ms of frames work no bounced light out", async () => {
    await show(createNewGame());
    await finished();
    const bakes = watchBakes();
    const unitId = store.getState().units[0]?.id ?? "";

    store.dispatch({ type: "units.move", args: { unitIds: [unitId], by: { x: 100, y: 0 } } });
    const until = performance.now() + 1000;
    while (performance.now() < until) {
      invalidate();
      await frames(1);
    }

    expect(bakes).toEqual([]);
  });

  it("[light.bounce-update#still] a game whose bounced light is finished draws no frame in 1000 ms", async () => {
    await show({ ...tableWith(), terrain: [barn] });
    await finished();
    const drawn = watchFrames([]);

    await frames(60);

    expect(drawn).toEqual([]);
  });

  it("[light.bounce-update#mat] choosing Desert drops the grass light by the next frame and lights the scene with the desert sky until its own is finished", async () => {
    await show({ ...tableWith(), terrain: [barn] });
    const grass = await finished();
    const disposed = vi.spyOn(LightProbeGridWebGL.prototype, "dispose");
    const drawn = watchFrames([]);

    let changedAt: number | undefined;
    const unsubscribe = store.subscribe(() => {
      changedAt ??= drawn.length;
    });
    await chooseToolbarItem(page, "Game", "Table", "Desert");
    unsubscribe();

    await expect.poll(() => drawn.length).toBeGreaterThan(changedAt ?? Number.POSITIVE_INFINITY);
    expect(drawn[changedAt ?? 0]).toMatchObject({ environment: "sky-light:desert", grid: false });
    expect(disposed.mock.contexts).toContain(grass);
    const desert = await finished();
    expect(desert).not.toBe(grass);
    expect(viewScene().environment).toBe(null);
  });

  it("[light.bounce-update] unmounting the view while light is being worked out disposes every grid, with no error", async () => {
    const errors = vi.spyOn(console, "error");
    const baked = new Set<unknown>();
    const disposed = new Set<unknown>();
    const { bake, dispose } = LightProbeGridWebGL.prototype;
    vi.spyOn(LightProbeGridWebGL.prototype, "bake").mockImplementation(function (
      this: LightProbeGridWebGL,
      renderer,
      scene,
      options,
    ) {
      baked.add(this);
      bake.call(this, renderer, scene, options);
    });
    vi.spyOn(LightProbeGridWebGL.prototype, "dispose").mockImplementation(function (
      this: LightProbeGridWebGL,
    ) {
      disposed.add(this);
      dispose.call(this);
    });
    const screen = await show({ ...tableWith(), terrain: [barn] }, tinyGrid(5));
    await expect.poll(() => baked.size, { timeout: FINISHED_TIMEOUT_MS }).toBeGreaterThan(0);

    await screen.unmount();

    expect([...baked].filter((grid) => !disposed.has(grid))).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});
