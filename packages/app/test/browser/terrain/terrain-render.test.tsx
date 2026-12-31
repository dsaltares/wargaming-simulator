import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { Box3, Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { createMatTextures, type MatTextures } from "#/renderer/mat-textures.ts";
import { getScene, getViewRenderer } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { recordingLoader } from "#test/browser/mat-texture-helpers.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { frames } from "#test/browser/view-helpers.ts";

const HILL_ID = "HiLLXq8_Pw3rTz-k7Ld5A";

function hill(
  x: number,
  width: number,
  depth: number,
  height: number,
  kind: TerrainPiece["kind"] = "hill",
): TerrainPiece {
  return {
    id: HILL_ID,
    kind,
    position: { x, y: 0 },
    facing: 0,
    size: { type: "area", outline: "oval", width, depth, height },
  };
}

function withTerrain(state: GameState, ...terrain: TerrainPiece[]): GameState {
  return { ...state, terrain };
}

/** The named object once the scene has mounted it. */
async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function hillMesh(object: Object3D): Mesh {
  const mesh = object.children.find((child) => child instanceof Mesh);
  if (!(mesh instanceof Mesh)) {
    throw new Error(`No mesh in ${object.name}`);
  }
  return mesh;
}

function material(mesh: Mesh): MeshStandardMaterial {
  return mesh.material as MeshStandardMaterial;
}

/** What the mesh draws: its bounds cut by its material's clipping planes, in core axes. */
function drawnExtent(mesh: Mesh) {
  mesh.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(mesh);
  for (const plane of material(mesh).clippingPlanes ?? []) {
    const { normal, constant } = plane;
    // Each plane keeps n·p + c ≥ 0 along one axis.
    const axis = (["x", "y", "z"] as const).find((name) => normal[name] !== 0) ?? "x";
    const sign = normal[axis];
    if (sign > 0) {
      box.min[axis] = Math.max(box.min[axis], -constant / sign);
    } else {
      box.max[axis] = Math.min(box.max[axis], -constant / sign);
    }
  }
  return {
    x: [box.min.x, box.max.x],
    y: [-box.max.z, -box.min.z],
    h: [box.min.y, box.max.y],
  };
}

/** The largest gap between the values and the expected ones; NaN when their counts differ. */
function deviation(actual: number[], expected: number[]): number {
  if (actual.length !== expected.length) {
    return Number.NaN;
  }
  return Math.max(...expected.map((value, i) => Math.abs((actual[i] ?? Number.NaN) - value)));
}

describe("terrain on the table", () => {
  let store: AppStore;
  let matTextures: MatTextures;

  beforeEach(async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
    matTextures = createMatTextures(recordingLoader().load);
    await render(<App store={store} matTextures={matTextures} />);
    await sceneObject("table");
  });

  it("[terrain.render#hill] a 305 × 203 mm hill spans its outline with its top at 38", async () => {
    window.__wargaming?.setGame(withTerrain(tableWith(), hill(0, 305, 203, 38)));

    const drawn = drawnExtent(hillMesh(await sceneObject(`terrain:${HILL_ID}`)));

    expect(deviation(drawn.x, [-152.5, 152.5])).toBeLessThanOrEqual(0.5);
    expect(deviation(drawn.y, [-101.5, 101.5])).toBeLessThanOrEqual(0.5);
    expect(deviation([drawn.h[1] ?? Number.NaN], [38])).toBeLessThanOrEqual(0.5);
  });

  it("[terrain.render#mat] the hill shows the desert texture once the mat changes to desert", async () => {
    matTextures.get("desert");
    await expect.poll(() => matTextures.get("desert").status).toBe("ready");
    window.__wargaming?.setGame(withTerrain(tableWith(), hill(0, 305, 203, 38)));
    const group = await sceneObject(`terrain:${HILL_ID}`);
    await expect.poll(() => material(hillMesh(group)).map?.name).toBe("mat:grass");

    store.dispatch({ type: "table.set-mat", args: { mat: "desert" } });
    await frames(1);

    expect(material(hillMesh(group)).map?.name).toBe("mat:desert");
  });

  it("[terrain.clip#half-hill] a hill at the east edge is drawn only up to the edge", async () => {
    window.__wargaming?.setGame(withTerrain(tableWith(), hill(914, 305, 203, 38)));

    const drawn = drawnExtent(hillMesh(await sceneObject(`terrain:${HILL_ID}`)));

    expect(deviation(drawn.x, [761.5, 914.5])).toBeLessThanOrEqual(0.5);
    expect(getViewRenderer()?.localClippingEnabled).toBe(true);
  });

  it("[ground.stands#slope] a stand on the slope sits at 20 and leans 33.7° north; one on top is upright at 40", async () => {
    const base = { shape: "rect", width: 25, depth: 25 } as const;
    const slope = "SLopeXq8_Pw3rTz-k7Ld5";
    const top = "TopXXXq8_Pw3rTz-k7Ld5";
    const game = tableWith(standAt(slope, base, 0, 170), standAt(top, base, 0, 0));
    window.__wargaming?.setGame(withTerrain(game, hill(0, 400, 400, 40)));
    await frames(1);

    const pose = async (id: string) => {
      const stand = await sceneObject(`stand:${id}`);
      stand.updateWorldMatrix(true, false);
      const bottom = stand.getWorldPosition(new Vector3());
      const up = new Vector3(0, 1, 0).applyQuaternion(
        stand.getWorldQuaternion(stand.quaternion.clone()),
      );
      return { bottom, up };
    };
    const onSlope = await pose(slope);
    expect(Math.abs(onSlope.bottom.y - 20)).toBeLessThanOrEqual(0.1);
    expect(deviation([onSlope.bottom.x, -onSlope.bottom.z], [0, 170])).toBeLessThanOrEqual(0.1);
    const lean = (Math.atan2(-onSlope.up.z, onSlope.up.y) * 180) / Math.PI;
    expect(Math.abs(lean - 33.7)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(onSlope.up.x)).toBeLessThan(1e-6);
    expect(window.__wargaming?.getGroundHeight(0, 170)).toBeCloseTo(20, 2);

    const onTop = await pose(top);
    expect(Math.abs(onTop.bottom.y - 40)).toBeLessThanOrEqual(0.1);
    expect(deviation([onTop.up.x, onTop.up.y, onTop.up.z], [0, 1, 0])).toBeLessThan(1e-6);
  });

  it.each(["steep-hill", "wooded-hill"] as const)(
    "[ground.stands] a stand on top of a %s is lifted to its height, as on a hill",
    async (kind) => {
      const base = { shape: "rect", width: 25, depth: 25 } as const;
      const top = "TopXXXq8_Pw3rTz-k7Ld5";
      window.__wargaming?.setGame(
        withTerrain(tableWith(standAt(top, base, 0, 0)), hill(0, 400, 400, 40, kind)),
      );
      await frames(1);

      const stand = await sceneObject(`stand:${top}`);
      await expect
        .poll(() => {
          stand.updateWorldMatrix(true, false);
          return stand.getWorldPosition(new Vector3()).y;
        })
        .toBeCloseTo(40, 1);
      const drawn = drawnExtent(hillMesh(await sceneObject(`terrain:${HILL_ID}`)));
      expect(deviation([drawn.h[1] ?? Number.NaN], [40])).toBeLessThanOrEqual(0.5);
    },
  );

  it("draws the stand outlines and the rotate handle over hills, before the stands", async () => {
    const id = store.getState().stands[0]?.id ?? "";
    window.__wargaming?.setGame(withTerrain(store.getState(), hill(0, 400, 400, 40)));
    const overlays = [
      await sceneObject(`stand-selected:${id}`),
      await sceneObject("rotate-handle"),
    ];
    const stand = await sceneObject(`stand:${id}`);

    for (const overlay of overlays) {
      const meshes: Mesh[] = [];
      overlay.traverse((object) => {
        if (object instanceof Mesh) {
          meshes.push(object);
        }
      });
      expect(meshes.length).toBeGreaterThan(0);
      expect(meshes.map((mesh) => material(mesh).depthTest)).toEqual(meshes.map(() => false));
    }
    expect(overlays[0]?.renderOrder).toBeLessThan(stand.renderOrder);
    expect(overlays[1]?.renderOrder).toBeGreaterThan(stand.renderOrder);
  });
});
