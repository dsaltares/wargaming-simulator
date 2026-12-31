import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  type DirectionalLight,
  Matrix4,
  type Mesh,
  Raycaster,
  type Scene,
  type ShadowMaterial,
  Vector2,
  Vector3,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { trayRect } from "#/logic/dice-tray.ts";
import { SHADOW_MAP_SIZE } from "#/renderer/lighting/scene-lighting.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const GROUND_DEPTH = 70;

function viewScene(): Scene {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

const sun = () => viewScene().getObjectByName("sun") as DirectionalLight;
const ground = () => viewScene().getObjectByName("sky-ground") as Mesh;

/** The corners of the table and the dice tray, on the table top, in Three's axes. */
function tableAndTrayCorners(width: number, depth: number): Vector3[] {
  const tray = trayRect({ width, depth });
  const rects = [
    { x: 0, y: 0, width, depth },
    { ...tray.centre, width: tray.width, depth: tray.depth },
  ];
  return rects.flatMap((rect) =>
    [-1, 1].flatMap((sx) =>
      [-1, 1].map(
        (sy) => new Vector3(rect.x + (sx * rect.width) / 2, 0, -(rect.y + (sy * rect.depth) / 2)),
      ),
    ),
  );
}

/** The sun's shadow projection, as the shadow pass of the next frame will use it. */
function shadowProjection(): Matrix4 {
  const light = sun();
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  light.shadow.updateMatrices(light);
  const { camera } = light.shadow;
  return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

/** Whether the points lie inside the shadow area `projection` draws. */
function inShadowArea(projection: Matrix4, points: Vector3[]): boolean {
  return points.every((point) => {
    const ndc = point.clone().applyMatrix4(projection);
    return Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) < 1;
  });
}

/** The shadow projection of the first frame drawn after the game changes. */
function firstFrameAfterChange(store: AppStore) {
  const scene = viewScene();
  const seen: { projection?: Matrix4 } = {};
  let changed = false;
  const unsubscribe = store.subscribe(() => {
    changed = true;
  });
  scene.onBeforeRender = () => {
    if (changed && seen.projection === undefined) {
      seen.projection = shadowProjection();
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

describe("the sun's shadows", () => {
  let store: AppStore;

  async function show() {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} shadowMapSize={SHADOW_MAP_SIZE} />);
    return mountedCamera();
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[light.shadow-area#resize] a wider table and its undo are inside the shadow area by the next frame", async () => {
    await show();
    expect(inShadowArea(shadowProjection(), tableAndTrayCorners(1829, 1219))).toBe(true);

    const wider = firstFrameAfterChange(store);
    store.dispatch({ type: "table.setup", args: { width: 3600, depth: 1800 } });
    await expect.poll(() => wider.seen.projection).toBeDefined();
    wider.stop();
    expect(inShadowArea(wider.seen.projection as Matrix4, tableAndTrayCorners(3600, 1800))).toBe(
      true,
    );

    const back = firstFrameAfterChange(store);
    store.undo();
    await expect.poll(() => back.seen.projection).toBeDefined();
    back.stop();
    expect(store.getState().table.width).toBe(1829);
    const fitted = back.seen.projection as Matrix4;
    expect(inShadowArea(fitted, tableAndTrayCorners(1829, 1219))).toBe(true);
    expect(inShadowArea(fitted, tableAndTrayCorners(3600, 1800))).toBe(false);
  });

  it("[sky.ground#shadow] a ground 70 mm below the table top catches shadows past the table's and the tray's", async () => {
    await show();
    const floor = ground();
    floor.updateMatrixWorld();

    expect(sun().castShadow).toBe(true);
    expect(floor.receiveShadow).toBe(true);
    expect(floor.castShadow).toBe(false);
    const material = floor.material as ShadowMaterial;
    expect(material.isShadowMaterial).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(new Vector3().setFromMatrixPosition(floor.matrixWorld).y).toBeCloseTo(-GROUND_DEPTH);

    const awayFromSun = new Vector3().subVectors(sun().target.position, sun().position).normalize();
    floor.geometry.computeBoundingBox();
    const extent = floor.geometry.boundingBox?.max.x ?? 0;
    for (const corner of tableAndTrayCorners(1829, 1219)) {
      const onGround = corner
        .clone()
        .addScaledVector(awayFromSun, (corner.y + GROUND_DEPTH) / -awayFromSun.y);
      expect(Math.abs(onGround.x)).toBeLessThan(extent);
      expect(Math.abs(onGround.z)).toBeLessThan(extent);
    }
  });

  it("[sky.ground#pick] clicking the ground beside the table selects nothing and applies no command", async () => {
    const view = await show();
    const stand = store.getState().stands[0];
    await expect.poll(() => getScene()?.getObjectByName(`stand:${stand?.id}`)).toBeTruthy();
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => window.__wargaming?.getSelection().ids).toHaveLength(1);
    const commands = window.__wargaming?.commandCount();
    const beside = pixelOf(view, { x: 1829 / 2 + 60, y: 0 });
    const { width, height } = canvasElement().getBoundingClientRect();
    expect(beside.x).toBeLessThan(width);
    expect(beside.y).toBeGreaterThan(0);
    expect(beside.y).toBeLessThan(height);

    const raycaster = new Raycaster();
    raycaster.setFromCamera(
      new Vector2((beside.x / width) * 2 - 1, 1 - (beside.y / height) * 2),
      view,
    );
    const hits = raycaster.intersectObjects(viewScene().children, true);
    expect(hits.map((hit) => hit.object.name)).not.toContain("sky-ground");

    await userEvent.pointer({ target: canvasElement(), coords: beside, keys: "[MouseLeft]" });

    await expect.poll(() => window.__wargaming?.getSelection()).toEqual({ kind: "units", ids: [] });
    expect(window.__wargaming?.commandCount()).toBe(commands);
  });
});
