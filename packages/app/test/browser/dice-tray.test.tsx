import type { Die } from "@wargaming/core/model/dice.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { Box3, type Object3D } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { restPose } from "#/logic/dice-tray.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { frames } from "./view-helpers.ts";

const TABLE = { width: 1829, depth: 1219 };

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function dieObjects(): Object3D[] {
  const found: Object3D[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith("die:")) {
      found.push(object);
    }
  });
  return found;
}

/** Applies a `dice.roll` and lets its dice, which land at once with reduced motion, be drawn. */
async function roll(store: AppStore, dice: Die[], target: number | null) {
  const result = store.dispatch({ type: "dice.roll", args: { dice, target, seed: 7 } });
  expect(result.ok).toBe(true);
  await sceneObject(`die:${dice.length - 1}`);
  await frames(2);
}

describe("the dice tray", () => {
  let store: AppStore;

  beforeEach(async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} prefersReducedMotion={() => true} />);
  });

  it("[dice.tray#place] a new game shows the 200 × 300 mm tray centred at (−1044.5, 0) and no die", async () => {
    const tray = await sceneObject("dice-tray");
    tray.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(tray);

    expect((box.min.x + box.max.x) / 2).toBeCloseTo(-1044.5, 3);
    expect(-(box.min.z + box.max.z) / 2).toBeCloseTo(0, 3);
    expect(box.max.x - box.min.x).toBeCloseTo(200, 3);
    expect(box.max.z - box.min.z).toBeCloseTo(300, 3);
    expect(dieObjects()).toHaveLength(0);
    expect(window.__wargaming?.getDicePoses()).toEqual([]);
  });

  it("[dice.tray-failed#dim] a D6 showing 2 is drawn at 0.4 opacity and one showing 5 at 1, with target 4", async () => {
    await sceneObject("dice-tray");

    await roll(
      store,
      [
        { kind: "d6", face: 2 },
        { kind: "d6", face: 5 },
      ],
      4,
    );

    const poses = window.__wargaming?.getDicePoses() ?? [];
    expect(poses.map(({ opacity }) => opacity)).toEqual([0.4, 1]);
  });

  it("draws every die opaque when the roll has no target", async () => {
    await sceneObject("dice-tray");

    await roll(
      store,
      [
        { kind: "d6", face: 1 },
        { kind: "d3", face: 2 },
      ],
      null,
    );

    const poses = window.__wargaming?.getDicePoses() ?? [];
    expect(poses.map(({ opacity }) => opacity)).toEqual([1, 1]);
  });

  it("[dice.tray] rests one die per die of the latest roll at its resting pose, reported in core coordinates", async () => {
    await sceneObject("dice-tray");
    const dice: Die[] = [
      { kind: "d6", face: 3 },
      { kind: "d3", face: 6 },
      { kind: "artillery", face: 6 },
      { kind: "scatter", face: 2, heading: 1350 },
    ];

    await roll(store, dice, null);

    expect(dieObjects()).toHaveLength(4);
    const poses = window.__wargaming?.getDicePoses() ?? [];
    expect(poses).toHaveLength(4);
    for (const [i, die] of dice.entries()) {
      const expected = restPose(TABLE, i, die);
      const pose = poses[i];
      for (const axis of ["x", "y", "z"] as const) {
        expect(pose?.position[axis]).toBeCloseTo(expected.position[axis], 3);
      }
      // q and −q are the same rotation, so compare |q · expected| with 1.
      const q = pose?.rotation ?? { x: 0, y: 0, z: 0, w: 0 };
      const r = expected.rotation;
      expect(Math.abs(q.x * r.x + q.y * r.y + q.z * r.z + q.w * r.w)).toBeCloseTo(1, 6);
    }
  });

  it("[dice.tray] shows only the latest roll's dice, and none after undoing the only roll", async () => {
    await sceneObject("dice-tray");
    await roll(
      store,
      [
        { kind: "d6", face: 1 },
        { kind: "d6", face: 2 },
        { kind: "d6", face: 3 },
      ],
      null,
    );
    await roll(store, [{ kind: "d6", face: 4 }], null);
    expect(dieObjects()).toHaveLength(1);

    store.undo();
    store.undo();
    await expect.poll(() => dieObjects().length).toBe(0);
  });
});
