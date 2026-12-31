import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { Box3, type Mesh, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const HILL_ID = "HiLLXq8_Pw3rTz-k7Ld5A";
const CREST = `terrain-crest:${HILL_ID}`;
const GROUP = `terrain:${HILL_ID}`;
const OVAL: AreaSize = { type: "area", outline: "oval", width: 240, depth: 160, height: 20 };

function hill(size: AreaSize, facing = 0, kind: TerrainPiece["kind"] = "hill"): TerrainPiece {
  return { id: HILL_ID, kind, position: { x: 0, y: 0 }, facing, size };
}

function triumph(...terrain: TerrainPiece[]): GameState {
  return { ...tableWith(), game: "triumph", terrain };
}

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

/** The object's world bounds in core axes: x, y on the table and h up. */
function bounds(object: Object3D) {
  object.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(object);
  return { x: [box.min.x, box.max.x], y: [-box.max.z, -box.min.z], h: [box.min.y, box.max.y] };
}

/** The largest gap between the values and the expected ones. */
function deviation(actual: number[], expected: number[]): number {
  return Math.max(...expected.map((value, i) => Math.abs((actual[i] ?? Number.NaN) - value)));
}

/** Each vertex of the hill mesh in world space, in core axes, with its height. */
function hillVertices(group: Object3D): { x: number; y: number; h: number }[] {
  const mesh = group.children[0] as Mesh;
  mesh.updateWorldMatrix(true, false);
  const position = mesh.geometry.getAttribute("position");
  return Array.from({ length: position.count }, (_, i) => {
    const v = new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    return { x: v.x, y: -v.z, h: v.y };
  });
}

describe("hill crests and flat sides", () => {
  let store: AppStore;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    await sceneObject(GROUP);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[pack.crest#oval] a gentle hill's crest runs from (0, -90) to (0, 90) at height 20", async () => {
    await show(triumph(hill(OVAL, 900)));

    const drawn = bounds(await sceneObject(CREST));

    expect(deviation(drawn.x, [-1, 1])).toBeLessThan(1);
    expect(deviation(drawn.y, [-90, 90])).toBeLessThan(1);
    expect(deviation(drawn.h, [20, 20])).toBeLessThan(1);
  });

  it.each(["steep-hill", "wooded-hill"] as const)(
    "[pack.crest] a %s shows its crest at its top's height",
    async (kind) => {
      await show(triumph(hill(OVAL, 0, kind)));

      expect(deviation(bounds(await sceneObject(CREST)).h, [20, 20])).toBeLessThan(1);
    },
  );

  it("[pack.crest] an edge hill's crest lies all on the hill's side of its flat side", async () => {
    const size: AreaSize = {
      type: "area",
      outline: "half-oval",
      width: 400,
      depth: 200,
      height: 40,
    };
    await show(triumph(hill(size)));

    const drawn = bounds(await sceneObject(CREST));

    expect(deviation(drawn.x, [-150, 150])).toBeLessThan(1);
    expect(deviation(drawn.y, [-100, -98])).toBeLessThan(0.1);
    expect(deviation(drawn.h, [40, 40])).toBeLessThan(1);
  });

  it("[pack.crest] the crest follows a resize", async () => {
    await show(triumph(hill(OVAL, 900)));
    await sceneObject(CREST);

    const size = { ...OVAL, width: 300 };
    store.dispatch({ type: "terrain.resize", args: { terrainId: HILL_ID, size } });
    await frames(2);

    expect(deviation(bounds(await sceneObject(CREST)).y, [-120, 120])).toBeLessThan(1);
  });

  it("[pack.crest] the crest follows a drag", async () => {
    await show(triumph(hill(OVAL, 900)));
    await sceneObject(CREST);
    const view = await mountedCamera();
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Terrain" }));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 100, y: 50 }) },
    ]);
    await frames(2);

    const drawn = bounds(await sceneObject(CREST));
    expect(deviation(drawn.x, [99, 101])).toBeLessThan(2);
    expect(deviation(drawn.y, [-40, 140])).toBeLessThan(2);
  });

  it("[pack.crest#generic] a Generic game's hill has no crest", async () => {
    await show({ ...tableWith(), terrain: [hill(OVAL)] });
    await frames(2);

    expect(getScene()?.getObjectByName(CREST)).toBeUndefined();
  });

  it.each([0, 900, 300])(
    "[ground.height#flat-side] a half oval at facing %i ends at its flat side in a vertical face",
    async (facing) => {
      const size: AreaSize = {
        type: "area",
        outline: "half-oval",
        width: 400,
        depth: 200,
        height: 40,
      };
      await show({ ...tableWith(), terrain: [hill(size, facing)] });

      const turn = (facing * Math.PI) / 1800;
      const inward = { x: Math.sin(turn), y: Math.cos(turn) };
      const vertices = hillVertices(await sceneObject(GROUP));
      const depth = ({ x, y }: { x: number; y: number }) => x * inward.x + y * inward.y + 100;
      const onSide = vertices.filter((v) => Math.abs(depth(v)) < 0.01);
      const middle = onSide.filter((v) => Math.abs(v.x * inward.y - v.y * inward.x) < 6);

      expect(Math.min(...vertices.map(depth))).toBeGreaterThan(-0.01);
      expect(Math.max(...onSide.map((v) => v.h))).toBeCloseTo(40, 1);
      expect(middle.map((v) => v.h)).toEqual(expect.arrayContaining([0]));
      expect(Math.max(...middle.map((v) => v.h))).toBeCloseTo(40, 1);
    },
  );
});
