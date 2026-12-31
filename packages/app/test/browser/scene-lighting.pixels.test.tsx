import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { createRoot, type Root } from "react-dom/client";
import {
  FloatType,
  type Material,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  WebGLRenderTarget,
} from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MAT_ORDER } from "#/logic/mats.ts";
import { getViewRenderer } from "#/renderer/scene-access.ts";
import { PLACEHOLDER_NAME, TERRAIN_PREFIX } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { ThemeProvider } from "#/theme/theme-provider.tsx";
import { look, sunDirection, viewScene } from "./lighting-helpers.ts";
import { resetTheme } from "./theme-helpers.tsx";

const BARN_ID = "BaRNXq8_Pw3rTz-k7Ld5A";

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

describe("the soft light", () => {
  let store: AppStore;
  let root: Root;

  // One app for every mat: software GL takes seconds on CI to load it and bake its first sky.
  beforeAll(async () => {
    await resetTheme();
    store = createAppStore({ ...createNewGame(), terrain: [barnPiece()] });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    root.render(
      <ThemeProvider>
        <App store={store} enableAdvancedLighting />
      </ThemeProvider>,
    );
    await vi.waitFor(() => expect(barnMaterial()).toBeDefined(), { timeout: 20_000 });
  });

  afterAll(() => root.unmount());

  it.each(MAT_ORDER)(
    "[light.sky#shade] the side of a loaded barn facing away from the sun gets soft light on %s",
    (mat) => {
      store.dispatch({ type: "table.set-mat", args: { mat } });

      expect(look().softLight).toBe(`sky-light:${mat}`);
      const light = softLightOnShadedSide(barnMaterial() as Material);
      for (const component of ["r", "g", "b"] as const) {
        expect(light[component], component).toBeGreaterThan(0);
      }
    },
  );
});
