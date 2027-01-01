import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  Color,
  type DirectionalLight,
  InstancedMesh,
  type MeshStandardMaterial,
  type Scene,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { scatter } from "#/logic/terrain-scatter.ts";
import { thumbnailPiece } from "#/logic/terrain-thumbnail.ts";
import { THUMBNAIL_BACKGROUND } from "#/renderer/colours.ts";
import { GROUND_NAME, SUN_NAME } from "#/renderer/lighting/scene-lighting.tsx";
import { getScene, getViewRenderer } from "#/renderer/scene-access.ts";
import { SCATTER_PREFIX } from "#/renderer/terrain/flat-piece.tsx";
import { ThumbnailView } from "#/renderer/thumbnail-view.tsx";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";

function viewScene(): Scene {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

function scatterMeshes(): InstancedMesh[] {
  const meshes: InstancedMesh[] = [];
  viewScene().traverse((object) => {
    if (object instanceof InstancedMesh && object.name.startsWith(SCATTER_PREFIX)) {
      meshes.push(object);
    }
  });
  return meshes;
}

/** The colours of the wood's loaded trees, by material name. */
function treeColours(): Record<string, string> {
  const colours: Record<string, string> = {};
  for (const mesh of scatterMeshes()) {
    for (const material of [mesh.material].flat() as MeshStandardMaterial[]) {
      colours[material.name] = material.color.getHexString();
    }
  }
  return colours;
}

// Each tree model loads on its own: wait for every one the wood scatters, not just the first.
const WOOD_ITEMS = [...new Set(scatter(thumbnailPiece("wood")).map(({ item }) => item))].sort();

/** The sun, the soft light, the renderer's tone mapping and the trees' colours the view draws with. */
async function lightingOfLoadedWood() {
  await expect
    .poll(
      () =>
        scatterMeshes()
          .map(({ name }) => name.slice(SCATTER_PREFIX.length))
          .sort(),
      { timeout: 10000 },
    )
    .toEqual(WOOD_ITEMS);
  const scene = viewScene();
  const sun = scene.getObjectByName(SUN_NAME) as DirectionalLight;
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const renderer = getViewRenderer();
  return {
    sunDirection: new Vector3()
      .setFromMatrixPosition(sun.matrixWorld)
      .sub(new Vector3().setFromMatrixPosition(sun.target.matrixWorld))
      .normalize()
      .toArray()
      .map((value) => value.toFixed(6)),
    sunColour: sun.color.getHexString(),
    sunStrength: sun.intensity,
    castsShadows: sun.castShadow && renderer?.shadowMap.enabled,
    softLight: scene.environment?.name,
    toneMapping: renderer?.toneMapping,
    exposure: renderer?.toneMappingExposure,
    trees: treeColours(),
  };
}

describe("the gallery's thumbnails", () => {
  it("[light.natural-models#thumbnails] a wood's thumbnail uses the sun, sky light and model colours of a wood on Grass", async () => {
    const thumbnail = await render(<ThumbnailView kind="wood" />);
    await expect.poll(() => viewScene().environment?.name).toBe("sky-light:grass");
    const inThumbnail = await lightingOfLoadedWood();
    const background = viewScene().background;
    const ground = viewScene().getObjectByName(GROUND_NAME);
    await thumbnail.unmount();

    const store = createAppStore({ ...createNewGame(), terrain: [thumbnailPiece("wood")] });
    expect(store.getState().table.mat).toBe("grass");
    await render(<App store={store} enableAdvancedLighting shadowMapSize={1024} />);
    await expect.poll(() => getScene()?.environment?.name).toBe("sky-light:grass");
    const onGrass = await lightingOfLoadedWood();

    expect(inThumbnail).toEqual(onGrass);
    expect(background).toBeInstanceOf(Color);
    expect((background as Color).getHexString()).toBe(
      new Color(THUMBNAIL_BACKGROUND).getHexString(),
    );
    expect(ground).toBeUndefined();
  });
});
