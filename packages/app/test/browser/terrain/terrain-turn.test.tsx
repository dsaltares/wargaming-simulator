import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { type Camera, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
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
  type ScreenPoint,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "AAAAAxxq8_Pw3rTz-k7Ld5";
const B = "BBBBBxxq8_Pw3rTz-k7Ld5";

function house(id: string, at: TablePoint): TerrainPiece {
  return { id, kind: "house", position: at, facing: 0, size: { type: "model" } };
}

function withTerrain(...terrain: TerrainPiece[]): GameState {
  return { ...tableWith(), terrain };
}

function handle(): Object3D | undefined {
  return getScene()?.getObjectByName("terrain-rotate-handle");
}

function handleShown(): boolean {
  return handle()?.visible === true;
}

/** How far the handle's centre is from `expected`, in mm; infinite while it is hidden. */
function handleOffFrom(expected: TablePoint): number {
  const object = handle();
  if (object?.visible !== true) {
    return Number.POSITIVE_INFINITY;
  }
  const at = object.getWorldPosition(new Vector3());
  return Math.hypot(at.x - expected.x, -at.z - expected.y);
}

/** The angle the piece's group is drawn turned by, in tenths of a degree (0 to 3599). */
function drawnTurn(id: string): number {
  const rotationY = getScene()?.getObjectByName(`terrain:${id}`)?.rotation.y ?? Number.NaN;
  return (Math.round((-rotationY * 1800) / Math.PI) + 3600) % 3600;
}

function facingOf(store: AppStore, id: string): number | undefined {
  return store.getState().terrain.find((piece) => piece.id === id)?.facing;
}

describe("turning terrain", () => {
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

  async function clickAt(point: TablePoint, shift = false) {
    if (shift) {
      await userEvent.keyboard("{Shift>}");
    }
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
    if (shift) {
      await userEvent.keyboard("{/Shift}");
    }
  }

  async function showSelected(game: GameState) {
    await show(game);
    await clickAt({ x: 0, y: 0 });
    await expect.poll(() => bridge().getTerrainSelection()).toEqual([A]);
    await expect.poll(handleShown).toBe(true);
  }

  /** The view pixel over the handle's sphere. */
  function overHandle(): ScreenPoint {
    const object = handle();
    if (object === undefined) {
      throw new Error("No terrain rotate handle in the scene");
    }
    const ndc = object.getWorldPosition(new Vector3()).project(view);
    const { width, height } = canvasElement().getBoundingClientRect();
    return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
  }

  async function turnTowards(point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: overHandle(), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, point) },
    ]);
    await frames(2);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[terrain-turn.handle#house] clicking a house at (0, 0) draws its handle at (0, 66)", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 })));
    await frames(2);
    await expect.poll(handleShown).toBe(false);

    await clickAt({ x: 0, y: 0 });

    await expect.poll(() => handleOffFrom({ x: 0, y: 66 })).toBeLessThanOrEqual(0.5);
    expect(getScene()?.getObjectByName("rotate-handle")?.visible).toBe(false);
  });

  it("[terrain-turn.handle] dragging the handle to (100, 0) turns the piece and applies one terrain.rotate on release", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));

    await turnTowards({ x: 100, y: 0 });
    await expect.poll(() => drawnTurn(A)).toBe(900);
    await expect.poll(() => handleOffFrom({ x: 66, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(bridge().commandCount()).toBe(0);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().getHistory().commands).toEqual([
      { type: "terrain.rotate", args: { terrainId: A, facing: 900 } },
    ]);
    await expect.poll(() => drawnTurn(A)).toBe(0);
    await expect.poll(() => bridge().getTerrainSelection()).toEqual([A]);
  });

  it("[terrain-turn.handle] Escape cancels the turn: no command, and the piece is drawn unturned", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));

    await turnTowards({ x: 100, y: 0 });
    await expect.poll(() => drawnTurn(A)).toBe(900);
    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);

    expect(bridge().commandCount()).toBe(0);
    await expect.poll(() => drawnTurn(A)).toBe(0);
    expect(facingOf(store, A)).toBe(0);
    await expect.poll(() => bridge().getTerrainSelection()).toEqual([A]);
  });

  it("[terrain-turn.handle] no handle with two pieces selected", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 }), house(B, { x: 250, y: 0 })));

    await clickAt({ x: 0, y: 0 });
    await clickAt({ x: 250, y: 0 }, true);
    await frames(2);

    await expect.poll(() => bridge().getTerrainSelection()).toEqual([A, B]);
    await expect.poll(handleShown).toBe(false);
  });

  it("[terrain-turn.handle] no handle while the piece is dragged", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 150, y: 0 }) },
    ]);
    await frames(2);
    await expect.poll(handleShown).toBe(false);

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await expect.poll(handleShown).toBe(true);
  });

  it("[terrain-turn.keys#steps] E, Q, Q and Shift+E each apply one terrain.rotate: 150, 0, 3450, 3460", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));
    const seen: [number, number | undefined][] = [];

    for (const keys of ["{KeyE}", "{KeyQ}", "{KeyQ}", "{Shift>}{KeyE}{/Shift}"]) {
      await userEvent.keyboard(keys);
      seen.push([bridge().commandCount(), facingOf(store, A)]);
    }

    expect(seen).toEqual([
      [1, 150],
      [2, 0],
      [3, 3450],
      [4, 3460],
    ]);
    expect(bridge().lastCommandType()).toBe("terrain.rotate");
  });

  it("[terrain-turn.keys#steps] each key repeat turns once more", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));

    for (const repeat of [false, true, true]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", repeat }));
    }

    expect(bridge().commandCount()).toBe(3);
    expect(facingOf(store, A)).toBe(450);
  });

  it("[terrain-turn.keys] E does nothing with two pieces or none selected", async () => {
    await show(withTerrain(house(A, { x: 0, y: 0 }), house(B, { x: 250, y: 0 })));

    await userEvent.keyboard("{KeyE}");
    await clickAt({ x: 0, y: 0 });
    await clickAt({ x: 250, y: 0 }, true);
    await userEvent.keyboard("{KeyE}");

    await expect.poll(() => bridge().getTerrainSelection()).toEqual([A, B]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[terrain-turn.keys] E does nothing during a drag or while a dialog is open", async () => {
    await showSelected(withTerrain(house(A, { x: 0, y: 0 })));
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 150, y: 0 }) },
    ]);
    await userEvent.keyboard("{KeyE}{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.dataset.state = "open";
    document.body.append(dialog);

    await userEvent.keyboard("{KeyE}");
    dialog.remove();

    expect(bridge().commandCount()).toBe(0);
    expect(facingOf(store, A)).toBe(0);
  });
});
