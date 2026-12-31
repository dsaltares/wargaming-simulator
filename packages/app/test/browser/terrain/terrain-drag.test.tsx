import type { GameState } from "@wargaming/core/model/game-state.ts";
import { clampTableOffset } from "@wargaming/core/model/table-offset.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  tablePointAt,
} from "#test/browser/view-helpers.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    releaseOutsideWindow: () => Promise<void>;
  }
}

type TablePoint = { x: number; y: number };

const A = "AAAAAxxq8_Pw3rTz-k7Ld5";
const B = "BBBBBxxq8_Pw3rTz-k7Ld5";

function house(id: string, at: TablePoint): TerrainPiece {
  return { id, kind: "house", position: at, facing: 0, size: { type: "model" } };
}

function withTerrain(...terrain: TerrainPiece[]): GameState {
  return { ...tableWith(), terrain };
}

/** Where the piece's group is drawn, in core axes: its offset from the piece's position. */
function drawnOffset(id: string): TablePoint {
  const group = getScene()?.getObjectByName(`terrain:${id}`);
  if (group === undefined) {
    throw new Error(`terrain:${id} is not drawn`);
  }
  return { x: group.position.x, y: -group.position.z };
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

describe("dragging terrain", () => {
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
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Terrain" }));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);
  }

  function over(point: TablePoint) {
    return pixelOf(view, point);
  }

  async function pressAndMoveTo(from: TablePoint, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over(from), keys: "[MouseLeft>]" },
      { target, coords: over(to) },
    ]);
    await frames(2);
  }

  async function clickAt(point: TablePoint, shift = false) {
    if (shift) {
      await userEvent.keyboard("{Shift>}");
    }
    await userEvent.pointer({ target: canvasElement(), coords: over(point), keys: "[MouseLeft]" });
    if (shift) {
      await userEvent.keyboard("{/Shift}");
    }
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[terrain-drag.move#two] dragging A to (100, 50) applies one terrain.move naming A and B", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 }), house(B, { x: 200, y: 0 })));
    await clickAt({ x: 0, y: 0 });
    await clickAt({ x: 200, y: 0 }, true);
    expect(bridge().getTerrainSelection()).toEqual([A, B]);

    await pressAndMoveTo({ x: 0, y: 0 }, { x: 100, y: 50 });
    expect(drawnOffset(B)).toEqual(drawnOffset(A));
    await expect.poll(() => Math.abs(drawnOffset(A).x - 100)).toBeLessThanOrEqual(1);
    expect(bridge().commandCount()).toBe(0);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().getHistory().commands).toEqual([
      { type: "terrain.move", args: { terrainIds: [A, B], by: { x: 100, y: 50 } } },
    ]);
    await expect.poll(() => drawnOffset(A)).toEqual({ x: 0, y: 0 });
    await expect.poll(() => drawnOffset(B)).toEqual({ x: 0, y: 0 });
  });

  it("[terrain-drag.move#two] dragging an unselected piece selects only it, and a release outside the window applies the move", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 }), house(B, { x: 200, y: 0 })));
    await clickAt({ x: 0, y: 0 });
    expect(bridge().getTerrainSelection()).toEqual([A]);

    await pressAndMoveTo({ x: 200, y: 0 }, { x: 200, y: -150 });
    expect(bridge().getTerrainSelection()).toEqual([B]);
    await commands.releaseOutsideWindow();

    await expect.poll(() => bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("terrain.move");
    expect(store.getState().terrain[0]?.position).toEqual({ x: 0, y: 0 });
    expect(Math.abs((store.getState().terrain[1]?.position.y ?? 0) + 150)).toBeLessThanOrEqual(1);
  });

  it("[camera.edge-pan#terrain-drag] dragging a house to the right edge pans east, the house following", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 })));
    bridge().setCamera({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    await frames(2);
    const { width, height } = canvasElement().getBoundingClientRect();
    const edge = { x: width - 10, y: height / 2 };
    const target = canvasElement();
    const grabbed = tablePointAt(view, over({ x: 0, y: 0 })) ?? { x: 0, y: 0 };

    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: edge },
    ]);

    await expect.poll(() => bridge().getCamera().focus.x, { timeout: 5000 }).toBeGreaterThan(100);
    // Read in one go, between frames: the camera and the drag both stepped in the last one.
    const under = tablePointAt(view, edge);
    expect(under).not.toBeNull();
    const { table, terrain } = store.getState();
    const pointed = under ?? grabbed;
    const by = { x: pointed.x - grabbed.x, y: pointed.y - grabbed.y };
    const expected = clampTableOffset(
      table,
      terrain.map(({ position }) => position),
      by,
    );
    expect(Math.abs(drawnOffset(A).x - expected.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(drawnOffset(A).y - expected.y)).toBeLessThanOrEqual(2);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[terrain-drag.move#escape] Escape cancels the drag: no command, and A is drawn at (0, 0)", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 })));

    await pressAndMoveTo({ x: 0, y: 0 }, { x: 100, y: 0 });
    await expect.poll(() => Math.abs(drawnOffset(A).x - 100)).toBeLessThanOrEqual(1);
    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);

    expect(bridge().commandCount()).toBe(0);
    await expect.poll(() => drawnOffset(A)).toEqual({ x: 0, y: 0 });
    expect(store.getState().terrain[0]?.position).toEqual({ x: 0, y: 0 });
    expect(bridge().getTerrainSelection()).toEqual([A]);
  });

  it("[terrain-drag.move#escape] a drag back to where it started applies nothing", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 })));

    await pressAndMoveTo({ x: 0, y: 0 }, { x: 100, y: 0 });
    await userEvent.pointer({ target: canvasElement(), coords: over({ x: 0, y: 0 }) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);

    expect(bridge().commandCount()).toBe(0);
    await expect.poll(() => drawnOffset(A)).toEqual({ x: 0, y: 0 });
  });

  it("[terrain-drag.cursor#states] the cursor goes grab, grabbing, then default", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 })));
    const target = canvasElement();
    const seen: string[] = [];

    await userEvent.pointer({ target, coords: over({ x: 0, y: 0 }) });
    seen.push(cursor());
    await pressAndMoveTo({ x: 0, y: 0 }, { x: 100, y: 0 });
    seen.push(cursor());
    // Past the east edge the piece stops at the edge, so the pointer is off every piece.
    await userEvent.pointer({ target, coords: over({ x: 960, y: 0 }) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.pointer({ target, coords: over({ x: 600, y: 400 }) });
    seen.push(cursor());

    expect(seen).toEqual(["grab", "grabbing", "default"]);
    expect(bridge().commandCount()).toBe(1);
  });

  it("[terrain-drag.edge#off] the drag reads the Snap toggle: on, a marsh on the left edge stays on it; off, it leaves it", async () => {
    localStorage.removeItem("wargaming.snap");
    const size = { type: "area", outline: "half-oval", width: 240, depth: 100 } as const;
    const piece: TerrainPiece = {
      id: A,
      kind: "marsh",
      position: { x: -430, y: 0 },
      facing: 900,
      size,
    };
    const table = { width: 960, depth: 640, mat: "grass" } as const;
    await show({ ...withTerrain(piece), game: "triumph", table });

    await pressAndMoveTo({ x: -430, y: 0 }, { x: -422, y: 60 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await expect.poll(() => bridge().commandCount()).toBe(1);
    expect(store.getState().terrain[0]?.position.x).toBe(-430);

    await userEvent.click(
      page.getByRole("toolbar").getByRole("button", { name: "Snap", exact: true }),
    );
    await pressAndMoveTo({ x: -430, y: 60 }, { x: -422, y: 120 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await expect.poll(() => bridge().commandCount()).toBe(2);
    expect(Math.abs((store.getState().terrain[0]?.position.x ?? 0) + 422)).toBeLessThanOrEqual(1);
  });
});
