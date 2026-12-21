import type { Deployment } from "@wargaming/core/model/deployment.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { Box3, Mesh, type MeshBasicMaterial, type Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { DEPLOY_LABEL_PREFIX } from "#/renderer/deployment-label.tsx";
import {
  DEPLOY_FILL_NAME,
  DEPLOY_LINE_PREFIX,
  DEPLOY_ZONE_PREFIX,
} from "#/renderer/deployment-layer.tsx";
import { getScene, getViewRenderer } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const ZONE_A = "ZoneA_q8_Pw3rTz-k7Ld5A";
const ZONE_B = "ZoneB_q8_Pw3rTz-k7Ld5A";
const LINE = "Line__q8_Pw3rTz-k7Ld5A";
const STAND = "Stand_q8_Pw3rTz-k7Ld5A";

// deploy.zones-geometry#open-battle
const OPEN_BATTLE: Deployment = {
  zones: [
    {
      id: ZONE_A,
      name: "Deployment Zone A",
      side: "a",
      outline: [
        { x: -914.5, y: 304.8 },
        { x: 914.5, y: 304.8 },
        { x: 914.5, y: 609.5 },
        { x: -914.5, y: 609.5 },
      ],
    },
    {
      id: ZONE_B,
      name: "Deployment Zone B",
      side: "b",
      outline: [
        { x: -914.5, y: -609.5 },
        { x: 914.5, y: -609.5 },
        { x: 914.5, y: -304.8 },
        { x: -914.5, y: -304.8 },
      ],
    },
  ],
  lines: [],
};

function withDeployment(state: GameState, deployment: Deployment): GameState {
  return { ...state, deployment };
}

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function meshIn(object: Object3D, name?: string): Mesh {
  let found: Mesh | undefined;
  object.traverse((child) => {
    if (
      found === undefined &&
      child instanceof Mesh &&
      (name === undefined || child.name === name)
    ) {
      found = child;
    }
  });
  if (found === undefined) {
    throw new Error(`No mesh in ${object.name}`);
  }
  return found;
}

function material(mesh: Mesh): MeshBasicMaterial {
  return mesh.material as MeshBasicMaterial;
}

/** What the mesh draws in plan: its bounds cut by its material's clipping planes, in core axes. */
function drawnPlan(mesh: Mesh) {
  mesh.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(mesh);
  for (const { normal, constant } of material(mesh).clippingPlanes ?? []) {
    const axis = (["x", "y", "z"] as const).find((name) => normal[name] !== 0) ?? "x";
    const sign = normal[axis];
    if (sign > 0) {
      box.min[axis] = Math.max(box.min[axis], -constant / sign);
    } else {
      box.max[axis] = Math.min(box.max[axis], -constant / sign);
    }
  }
  return { x: [box.min.x, box.max.x], y: [-box.max.z, -box.min.z] };
}

function deviation(actual: number[], expected: number[]): number {
  return Math.max(...expected.map((value, i) => Math.abs((actual[i] ?? Number.NaN) - value)));
}

async function show(game: GameState) {
  await resetTheme();
  await render(<App store={createAppStore(game)} />);
  await sceneObject("table");
}

describe("deployment on the table", () => {
  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  describe("drawn", () => {
    beforeEach(async () => {
      await show(createNewGame());
    });

    it("[deploy.render#open-battle] Open Battle's zones are filled in their side colours with A's name at its centre", async () => {
      window.__wargaming?.setGame(withDeployment(tableWith(), OPEN_BATTLE));

      const zoneA = meshIn(await sceneObject(`${DEPLOY_ZONE_PREFIX}${ZONE_A}`), DEPLOY_FILL_NAME);
      const zoneB = meshIn(await sceneObject(`${DEPLOY_ZONE_PREFIX}${ZONE_B}`), DEPLOY_FILL_NAME);
      expect(deviation(drawnPlan(zoneA).x, [-914.5, 914.5])).toBeLessThanOrEqual(0.5);
      expect(deviation(drawnPlan(zoneA).y, [304.8, 609.5])).toBeLessThanOrEqual(0.5);
      expect(deviation(drawnPlan(zoneB).x, [-914.5, 914.5])).toBeLessThanOrEqual(0.5);
      expect(deviation(drawnPlan(zoneB).y, [-609.5, -304.8])).toBeLessThanOrEqual(0.5);
      expect(`#${material(zoneA).color.getHexString()}`).toBe("#d64545");
      expect(`#${material(zoneB).color.getHexString()}`).toBe("#3d6fd6");
      expect([material(zoneA).opacity, material(zoneB).opacity]).toEqual([0.25, 0.25]);
      expect(material(zoneA).transparent).toBe(true);
      expect(getViewRenderer()?.localClippingEnabled).toBe(true);

      const label = await sceneObject(`${DEPLOY_LABEL_PREFIX}${ZONE_A}`);
      label.updateWorldMatrix(true, false);
      const centre = new Box3().setFromObject(label).getCenter(label.position.clone());
      expect(label.userData.shown).toBe("Deployment Zone A");
      expect(deviation([centre.x, -centre.z], [0, 457.2])).toBeLessThanOrEqual(1);
      // Lying on the ground and depth-tested, so pieces standing on it hide it.
      expect(new Box3().setFromObject(label).max.y).toBeLessThan(1);
      expect(material(meshIn(label)).depthTest).toBe(true);
    });

    it("[deploy.render#clip] a line past a 1219 × 610 mm table is drawn only up to its edges", async () => {
      const game = tableWith();
      const line = { id: LINE, from: { x: 0, y: -609.5 }, to: { x: 0, y: 609.5 } };
      window.__wargaming?.setGame(
        withDeployment(
          { ...game, table: { ...game.table, width: 1219, depth: 610 } },
          { zones: [], lines: [line] },
        ),
      );

      const band = meshIn(await sceneObject(`${DEPLOY_LINE_PREFIX}${LINE}`));

      expect(deviation(drawnPlan(band).y, [-305, 305])).toBeLessThanOrEqual(0.5);
      expect(`#${material(band).color.getHexString()}`).toBe("#ffffff");
    });
  });

  it("[deploy.render#not-picked] a stand is dragged through zone A, and a click on the zone clears the selection", async () => {
    const base = { shape: "rect", width: 25, depth: 25 } as const;
    await show(withDeployment(tableWith(standAt(STAND, base, 0, 400)), OPEN_BATTLE));
    await sceneObject(`stand:${STAND}`);
    const view = await mountedCamera();
    const target = canvasElement();
    const over = (point: TablePoint) => pixelOf(view, point);

    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 400 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 0, y: 200 }) },
      { target, coords: over({ x: 0, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await expect.poll(() => window.__wargaming?.commandCount()).toBe(1);
    const moved = window.__wargaming?.getState().stands[0]?.position;
    expect(deviation([moved?.x ?? Number.NaN, moved?.y ?? Number.NaN], [0, 0])).toBeLessThanOrEqual(
      2,
    );
    expect(window.__wargaming?.getSelection().ids.length).toBeGreaterThan(0);

    await userEvent.pointer({ target, coords: over({ x: 300, y: 500 }), keys: "[MouseLeft]" });

    await expect.poll(() => window.__wargaming?.getSelection().ids).toEqual([]);
  });
});
