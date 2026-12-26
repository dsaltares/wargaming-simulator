import type { Mat } from "@wargaming/core/model/mat.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { StrictMode } from "react";
import {
  type Color,
  CubeCamera,
  type DirectionalLight,
  FloatType,
  type Material,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RenderTarget,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { MAT_ORDER } from "#/logic/mats.ts";
import { SKIES } from "#/logic/sky-colours.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import { getScene, getViewRenderer } from "#/renderer/scene-access.ts";
import { PLACEHOLDER_NAME, TERRAIN_PREFIX } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { recordingLoader } from "./mat-texture-helpers.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { frames, mountedCamera } from "./view-helpers.ts";

const DEGREE = 180 / Math.PI;
const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";
const SNOW_GAME = `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"snow"},"terrain":[],"stands":[],"units":[],"rolls":[]},"commands":[],"step":0}`;

const undoButton = () =>
  page.getByRole("toolbar").getByRole("button", { name: "Undo", exact: true });

function viewScene(): Scene {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

function sun(): DirectionalLight {
  return viewScene().getObjectByName("sun") as DirectionalLight;
}

/** The unit direction from the table towards the sun. */
function sunDirection(): Vector3 {
  const light = sun();
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  const from = new Vector3().setFromMatrixPosition(light.target.matrixWorld);
  return new Vector3().setFromMatrixPosition(light.matrixWorld).sub(from).normalize();
}

/** The background, the sun's colour and strength, and the soft light the scene shows. */
function look() {
  const scene = viewScene();
  return {
    background: (scene.background as Texture | null)?.name,
    sun: sun().color.getHexString(),
    strength: sun().intensity,
    softLight: scene.environment?.name,
  };
}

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

function barnPiece(): TerrainPiece {
  return {
    id: BARN_ID,
    kind: "barn",
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "model" },
  };
}

/** A material of the loaded barn model, once it has replaced its placeholder. */
function barnMaterial(): Material | undefined {
  const materials: Material[] = [];
  viewScene()
    .getObjectByName(`${TERRAIN_PREFIX}${BARN_ID}`)
    ?.traverse((object) => {
      if (
        object instanceof Mesh &&
        object.name !== PLACEHOLDER_NAME &&
        object.parent?.name !== PLACEHOLDER_NAME
      ) {
        materials.push(...[object.material].flat());
      }
    });
  return materials.find((material) => "isMeshStandardMaterial" in material);
}

/**
 * The soft light on a vertical surface of `material` facing away from the sun: a 1 × 1 render of
 * it lit only by the view's `scene.environment`.
 */
function softLightOnShadedSide(material: Material) {
  const renderer = getViewRenderer();
  if (renderer === null) {
    throw new Error("No renderer mounted");
  }
  const away = sunDirection().negate().setY(0).normalize();
  const probe = new Scene();
  probe.environment = viewScene().environment;
  const wall = new Mesh(new PlaneGeometry(10, 10), material);
  wall.lookAt(away);
  probe.add(wall);
  const camera = new PerspectiveCamera(5, 1, 1, 1000);
  camera.position.copy(away).multiplyScalar(50);
  camera.lookAt(0, 0, 0);
  const target = new WebGLRenderTarget(1, 1, { type: FloatType, format: RGBAFormat });
  renderer.setRenderTarget(target);
  renderer.render(probe, camera);
  renderer.setRenderTarget(null);
  const pixel = new Float32Array(4);
  renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
  target.dispose();
  wall.geometry.dispose();
  return { r: pixel[0] ?? 0, g: pixel[1] ?? 0, b: pixel[2] ?? 0 };
}

describe("the sun and the sky", () => {
  let store: AppStore;
  let camera: CameraStore;
  let picks: (PickedFile | null)[];

  async function show(options: { failing?: string[]; terrain?: TerrainPiece[] } = {}) {
    await resetTheme();
    store = createAppStore({ ...createNewGame(), terrain: options.terrain ?? [] });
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

  it("[light.sky#shade] the side of a loaded barn facing away from the sun gets soft light on every mat", async () => {
    await show({ terrain: [barnPiece()] });
    await expect.poll(barnMaterial, { timeout: 10000 }).toBeDefined();
    const material = barnMaterial() as Material;

    for (const mat of MAT_ORDER) {
      store.dispatch({ type: "table.set-mat", args: { mat } });
      expect(look().softLight).toBe(`sky-light:${mat}`);
      const light = softLightOnShadedSide(material);
      for (const component of ["r", "g", "b"] as const) {
        expect(light[component], `${component} on ${mat}`).toBeGreaterThan(0);
      }
    }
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
