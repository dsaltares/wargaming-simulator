import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { Box3, type Camera, type LineBasicMaterial, LineLoop, type Object3D } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const F = "FieLDxq8_Pw3rTz-k7Ld5";
const R = "RoADxxq8_Pw3rTz-k7Ld5";
const W = "WooDxxq8_Pw3rTz-k7Ld5";
const H = "HouSExq8_Pw3rTz-k7Ld5";
const T = "ToWERxq8_Pw3rTz-k7Ld5";
const HILL = "HiLLxxq8_Pw3rTz-k7Ld5";
const POND = "PoNDxxq8_Pw3rTz-k7Ld5";

function piece(
  id: string,
  kind: TerrainPiece["kind"],
  at: TablePoint,
  rest: Partial<TerrainPiece> = {},
) {
  return { id, kind, position: at, facing: 0, size: { type: "model" }, ...rest } as TerrainPiece;
}

const FIELD = piece(
  F,
  "field",
  { x: 0, y: 0 },
  {
    size: { type: "area", outline: "rounded-rect", width: 254, depth: 152 },
  },
);
const ROAD = piece(
  R,
  "road",
  { x: 0, y: 0 },
  {
    size: {
      type: "path",
      width: 51,
      points: [
        { x: -300, y: 0 },
        { x: 300, y: 0 },
      ],
    },
  },
);

function wood(at: TablePoint): TerrainPiece {
  return piece(W, "wood", at, { size: { type: "area", outline: "oval", width: 254, depth: 203 } });
}

function withTerrain(state: GameState, ...terrain: TerrainPiece[]): GameState {
  return { ...state, terrain };
}

function toolbarButton(name: string) {
  return page.getByRole("toolbar").getByRole("button", { name, exact: true });
}

function terrainLabel(): string | null {
  const element = document.querySelector<HTMLElement>('[data-testid="terrain-label"]');
  return element === null || element.hidden ? null : element.textContent;
}

function highlight(id: string): Object3D | undefined {
  return getScene()?.getObjectByName(`terrain-selected:${id}`);
}

/** The outline's drawn bounds in core axes, cut by its material's clipping planes. */
function drawnOutline(object: Object3D) {
  if (!(object instanceof LineLoop)) {
    throw new Error(`${object.name} is not an outline`);
  }
  object.updateWorldMatrix(true, false);
  const box = new Box3().setFromObject(object);
  for (const { normal, constant } of (object.material as LineBasicMaterial).clippingPlanes ?? []) {
    const axis = normal.x !== 0 ? "x" : "z";
    const limit = -constant / normal[axis];
    if (normal[axis] > 0) {
      box.min[axis] = Math.max(box.min[axis], limit);
    } else {
      box.max[axis] = Math.min(box.max[axis], limit);
    }
  }
  return { x: [box.min.x, box.max.x], y: [-box.max.z, -box.min.z] };
}

describe("picking terrain", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.terrain) {
      await expect.poll(() => getScene()?.getObjectByName(`terrain-pick:${id}`)).toBeTruthy();
    }
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  async function turnOn() {
    await userEvent.click(toolbarButton("Terrain"));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);
  }

  async function clickAt(point: TablePoint, shift = false) {
    const keys = shift ? "{Shift>}" : "";
    if (shift) {
      await userEvent.keyboard(keys);
    }
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
    if (shift) {
      await userEvent.keyboard("{/Shift}");
    }
    await frames(1);
  }

  async function pointAt(point: TablePoint) {
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, point) });
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[terrain-select.click#topmost] the road over the field, then both, then nothing", async () => {
    await show(withTerrain(tableWith(), FIELD, ROAD));
    await turnOn();
    const seen: string[][] = [];

    await clickAt({ x: 0, y: 0 });
    seen.push(bridge().getTerrainSelection());
    await clickAt({ x: 0, y: 60 }, true);
    seen.push(bridge().getTerrainSelection());
    await clickAt({ x: -600, y: 400 });
    seen.push(bridge().getTerrainSelection());

    expect(seen).toEqual([[R], [R, F], []]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[terrain-select.click#topmost] Escape clears the terrain selection", async () => {
    await show(withTerrain(tableWith(), FIELD));
    await turnOn();
    await clickAt({ x: 0, y: 0 });
    expect(bridge().getTerrainSelection()).toEqual([F]);

    await userEvent.keyboard("{Escape}");

    expect(bridge().getTerrainSelection()).toEqual([]);
    expect(bridge().getTerrainMode()).toBe(true);
  });

  it("[terrain-select.highlight#outline] a selected house's outline spans x 49 to 151 and y -76 to 76", async () => {
    await show(withTerrain(tableWith(), piece(H, "house", { x: 100, y: 0 }, { facing: 900 })));
    await turnOn();
    expect(highlight(H)).toBeUndefined();

    await clickAt({ x: 100, y: 0 });
    await expect.poll(() => highlight(H)).toBeDefined();

    const drawn = drawnOutline(highlight(H) as Object3D);
    expect(Math.abs((drawn.x[0] ?? 0) - 49)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((drawn.x[1] ?? 0) - 151)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((drawn.y[0] ?? 0) + 76)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((drawn.y[1] ?? 0) - 76)).toBeLessThanOrEqual(0.5);
  });

  it("[terrain-select.highlight#outline] the outline of a field over the east edge stops at the edge, over terrain", async () => {
    await show(withTerrain(tableWith(), { ...FIELD, position: { x: 914, y: 0 } }));
    await turnOn();

    await clickAt({ x: 870, y: 0 });
    await expect.poll(() => highlight(F)).toBeDefined();

    const outline = highlight(F) as LineLoop;
    expect(Math.abs((drawnOutline(outline).x[1] ?? 0) - 914.5)).toBeLessThanOrEqual(0.5);
    const material = outline.material as LineBasicMaterial;
    expect(material.depthTest).toBe(false);
    expect(outline.renderOrder).toBeGreaterThan(0);
  });

  it("[terrain-select.click#topmost] a click past the table's edge doesn't pick the clipped part", async () => {
    await show(withTerrain(tableWith(), { ...FIELD, position: { x: 914, y: 0 } }));
    await turnOn();

    await clickAt({ x: 960, y: 0 });

    expect(bridge().getTerrainSelection()).toEqual([]);
  });

  it("[terrain-mode.exclusive#stand-below] clicking the stand on a wood selects the wood and no unit", async () => {
    await show(withTerrain(createNewGame(), wood({ x: 0, y: 0 })));
    await turnOn();

    await clickAt({ x: 0, y: 0 });

    expect(bridge().getTerrainSelection()).toEqual([W]);
    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[terrain-mode.exclusive#off] outside terrain mode the wood is neither picked, labelled nor moved", async () => {
    await show(withTerrain(tableWith(), wood({ x: 300, y: 0 })));
    const target = canvasElement();

    await clickAt({ x: 300, y: 0 });
    await pointAt({ x: 300, y: 0 });
    await frames(2);
    expect(terrainLabel()).toBeNull();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 300, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 400, y: 0 }) },
      { target, coords: pixelOf(view, { x: 400, y: 0 }), keys: "[/MouseLeft]" },
    ]);
    await frames(2);

    expect(bridge().getTerrainSelection()).toEqual([]);
    expect(highlight(W)).toBeUndefined();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().terrain[0]?.position).toEqual({ x: 300, y: 0 });
  });

  it("[terrain-mode.switch#off-clears] leaving terrain mode clears the selected wood", async () => {
    await show(withTerrain(tableWith(), wood({ x: 0, y: 0 })));
    await turnOn();
    await clickAt({ x: 0, y: 0 });
    expect(bridge().getTerrainSelection()).toEqual([W]);

    await userEvent.click(toolbarButton("Terrain"));
    await userEvent.click(toolbarButton("Terrain"));
    await frames(1);

    expect(bridge().getTerrainMode()).toBe(true);
    expect(bridge().getTerrainSelection()).toEqual([]);
    expect(highlight(W)).toBeUndefined();
  });

  it("[terrain-label.hover#watchtower] the label reads Watchtower · Building over it, then hides", async () => {
    await show(withTerrain(tableWith(), piece(T, "watchtower", { x: 0, y: 0 })));
    await turnOn();

    await pointAt({ x: 0, y: 0 });
    await expect.poll(terrainLabel).toBe("Watchtower · Building");
    await pointAt({ x: -500, y: 300 });
    await expect.poll(terrainLabel).toBeNull();
  });

  it("[pack.terrain#label] in a Triumph! game the label reads Gentle hill · Open over a hill, then Pond · Water over a pond", async () => {
    const hill = piece(
      HILL,
      "hill",
      { x: -200, y: 0 },
      {
        size: { type: "area", outline: "oval", width: 160, depth: 120, height: 20 },
      },
    );
    const pond = piece(
      POND,
      "pond",
      { x: 200, y: 0 },
      {
        size: { type: "area", outline: "oval", width: 160, depth: 120 },
      },
    );
    await show({ ...withTerrain(tableWith(), hill, pond), game: "triumph" });
    await turnOn();

    await pointAt({ x: -200, y: 0 });
    await expect.poll(terrainLabel).toBe("Gentle hill · Open");
    await pointAt({ x: 200, y: 0 });
    await expect.poll(terrainLabel).toBe("Pond · Water");
  });

  it("[terrain-label.hover#watchtower] the label hides when terrain mode is turned off", async () => {
    await show(withTerrain(tableWith(), piece(T, "watchtower", { x: 0, y: 0 })));
    await turnOn();
    await pointAt({ x: 0, y: 0 });
    await expect.poll(terrainLabel).toBe("Watchtower · Building");

    await userEvent.keyboard("{KeyT}");

    await expect.poll(terrainLabel).toBeNull();
  });
});
