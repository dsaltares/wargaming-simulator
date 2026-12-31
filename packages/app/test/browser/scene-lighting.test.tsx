import type { Mat } from "@wargaming/core/model/mat.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { StrictMode } from "react";
import {
  type Color,
  CubeCamera,
  type DirectionalLight,
  PMREMGenerator,
  RenderTarget,
  SRGBColorSpace,
  type WebGLRenderTarget,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SKIES } from "#/logic/sky-colours.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { look, sun, sunDirection, viewScene } from "./lighting-helpers.ts";
import { recordingLoader } from "./mat-texture-helpers.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { frames, mountedCamera } from "./view-helpers.ts";

const DEGREE = 180 / Math.PI;
const SNOW_GAME = `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"snow"},"terrain":[],"stands":[],"units":[],"rolls":[]},"commands":[],"step":0}`;

const undoButton = () =>
  page.getByRole("toolbar").getByRole("button", { name: "Undo", exact: true });

function lookOf(mat: Mat) {
  return {
    background: `sky:${mat}`,
    sun: SKIES[mat].sun.slice(1),
    strength: SKIES[mat].sunStrength,
    softLight: `sky-light:${mat}`,
  };
}

/** The look of the first frame drawn after the game changes. */
function firstFrameAfterChange(store: AppStore) {
  const scene = viewScene();
  const seen: { look?: ReturnType<typeof look> } = {};
  let changed = false;
  const unsubscribe = store.subscribe(() => {
    changed = true;
  });
  scene.onBeforeRender = () => {
    if (changed && seen.look === undefined) {
      seen.look = look();
    }
  };
  return {
    seen,
    stop: () => {
      unsubscribe();
      scene.onBeforeRender = () => undefined;
    },
  };
}

describe("the sun and the sky", () => {
  let store: AppStore;
  let camera: CameraStore;
  let picks: (PickedFile | null)[];

  async function show(options: { failing?: string[] } = {}) {
    await resetTheme();
    store = createAppStore({ ...createNewGame(), terrain: [] });
    camera = createCameraStore();
    picks = [];
    const files: GameFiles = {
      download: () => undefined,
      pick: () => Promise.resolve(picks.shift() ?? null),
      now: () => new Date(2026, 11, 25, 9, 0),
    };
    const matTextures = createMatTextures(recordingLoader(options.failing).load);
    await render(
      <App
        store={store}
        camera={camera}
        files={files}
        matTextures={matTextures}
        enableAdvancedLighting
      />,
    );
    await mountedCamera();
    await expect.poll(() => look().background).toBe("sky:grass");
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("[light.sun#direction] one sun stands 50° above the horizon in direction 300°", async () => {
    await show();

    const lights: DirectionalLight[] = [];
    viewScene().traverse((object) => {
      if ((object as DirectionalLight).isDirectionalLight) {
        lights.push(object as DirectionalLight);
      }
    });
    expect(lights.map((light) => light.name)).toEqual(["sun"]);
    const { x, y, z } = sunDirection();
    expect(Math.abs(Math.asin(y) * DEGREE - 50)).toBeLessThanOrEqual(1);
    expect(Math.abs(((Math.atan2(x, -z) * DEGREE + 360) % 360) - 300)).toBeLessThanOrEqual(1);
  });

  it("[light.sun#camera] panning, orbiting to yaw 180° and zooming leave the sun where it was", async () => {
    await show();
    const before = sunDirection();

    const params = camera.getParams();
    camera.setParams({ ...params, focus: { x: 400, y: -250 } });
    await frames(2);
    camera.setParams({ ...camera.getParams(), yaw: 180 });
    await frames(2);
    camera.setParams({ ...camera.getParams(), distance: params.distance / 3 });
    await frames(2);

    expect(sunDirection().distanceTo(before)).toBeLessThan(1e-9);
  });

  it("[sky.mats#choose] choosing Desert and undoing it switch the sky, the sun and the soft light by the next frame", async () => {
    await show();
    expect(look()).toEqual(lookOf("grass"));

    const toDesert = firstFrameAfterChange(store);
    await chooseToolbarItem(page, "Game", "Table", "Desert");
    await expect.poll(() => toDesert.seen.look).toBeDefined();
    toDesert.stop();
    expect(toDesert.seen.look).toEqual(lookOf("desert"));

    const back = firstFrameAfterChange(store);
    await userEvent.click(undoButton());
    await expect.poll(() => back.seen.look).toBeDefined();
    back.stop();
    expect(back.seen.look).toEqual(lookOf("grass"));
  });

  it("[sky.mats#load] a loaded game file whose mat is snow shows the snow sky", async () => {
    await show();
    picks.push({ name: "snow.json", text: SNOW_GAME });

    await chooseToolbarItem(page, "Game", "Load game…");

    await expect.poll(() => store.getState().table.mat).toBe("snow");
    expect(look()).toEqual(lookOf("snow"));
  });

  it("[sky.mats#texture-failed] a Desert texture that can't load still shows the desert sky", async () => {
    await show({ failing: ["/desert.jpg"] });

    await chooseToolbarItem(page, "Game", "Table", "Desert");

    await expect.poll(() => store.getState().table.mat).toBe("desert");
    expect(look()).toEqual(lookOf("desert"));
  });

  it("[sky.mats] a still scene draws no frames, and the sky is drawn once per mat", async () => {
    const bakes = vi.spyOn(CubeCamera.prototype, "update");
    await show();
    await frames(5);
    let drawn = 0;
    viewScene().onBeforeRender = () => {
      drawn += 1;
    };

    await frames(30);

    expect(drawn).toBe(0);
    store.dispatch({ type: "table.set-mat", args: { mat: "desert" } });
    store.dispatch({ type: "table.set-mat", args: { mat: "grass" } });
    store.dispatch({ type: "table.set-mat", args: { mat: "desert" } });
    const skies = bakes.mock.contexts.map((cube) => (cube as CubeCamera).renderTarget.texture.name);
    expect(skies.filter((name) => name.startsWith("sky:"))).toEqual(["sky:grass", "sky:desert"]);
  });

  it("[sky.mats] without advanced lighting the view bakes nothing and shows the mat's horizon", async () => {
    const backgrounds = vi.spyOn(CubeCamera.prototype, "update");
    const lights = vi.spyOn(PMREMGenerator.prototype, "fromScene");
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} matTextures={createMatTextures(recordingLoader().load)} />);
    await mountedCamera();
    store.dispatch({ type: "table.set-mat", args: { mat: "desert" } });

    const background = viewScene().background as Color;
    expect(background.isColor).toBe(true);
    expect(`#${background.getHexString(SRGBColorSpace)}`).toBe(SKIES.desert.horizon);
    expect(viewScene().environment).toBe(null);
    expect(sun().intensity).toBe(SKIES.desert.sunStrength);
    expect(backgrounds).not.toHaveBeenCalled();
    expect(lights).not.toHaveBeenCalled();
  });

  it("[sky.mats] mounting and unmounting the view under StrictMode leaves no render target behind", async () => {
    const backgrounds = vi.spyOn(CubeCamera.prototype, "update");
    const lights = vi.spyOn(PMREMGenerator.prototype, "fromScene");
    const generators = vi.spyOn(PMREMGenerator.prototype, "dispose");
    const disposed = vi.spyOn(RenderTarget.prototype, "dispose");
    await resetTheme();
    store = createAppStore(createNewGame());
    const matTextures = createMatTextures(recordingLoader().load);
    const screen = await render(
      <StrictMode>
        <App store={store} matTextures={matTextures} enableAdvancedLighting />
      </StrictMode>,
    );
    await mountedCamera();
    await expect.poll(() => look().background).toBe("sky:grass");
    store.dispatch({ type: "table.set-mat", args: { mat: "desert" } });
    expect(look().background).toBe("sky:desert");

    await screen.unmount();

    const created = [
      ...backgrounds.mock.contexts.map((cube) => (cube as CubeCamera).renderTarget),
      ...lights.mock.results.map((result) => result.value as WebGLRenderTarget),
    ];
    expect(created.length).toBeGreaterThanOrEqual(4);
    const gone = new Set(disposed.mock.contexts);
    expect(created.filter((target) => !gone.has(target))).toEqual([]);
    expect(generators).toHaveBeenCalledTimes(lights.mock.calls.length);
  });
});
