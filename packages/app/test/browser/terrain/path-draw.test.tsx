import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { DRAW_HINT } from "#/renderer/draw-hint.tsx";
import { PATH_DRAW_NAME, PATH_DRAW_POINTER_NAME } from "#/renderer/path-draw-mesh.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge, type TablePoint } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

const dialog = () => page.getByRole("dialog", { name: "Add terrain" });
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const hint = () => page.getByTestId("draw-hint");

function drawnObject(name: string) {
  return getScene()?.getObjectByName(name);
}

describe("drawing a path", () => {
  let store: AppStore;
  let view: Camera;
  let applied: unknown[];

  async function show(units: "in" | "cm" = "in") {
    await resetTheme();
    localStorage.setItem("wargaming.units", `"${units}"`);
    store = createAppStore(createNewGame());
    await render(<App store={store} />);
    view = await mountedCamera();
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  async function openRiver() {
    await chooseToolbarItem(page, "Add", "Add terrain");
    await expect.element(dialog()).toBeVisible();
    await userEvent.click(dialog().getByTestId("terrain-tile:river"));
  }

  async function drawRiver() {
    await openRiver();
    await userEvent.click(dialog().getByRole("button", { name: "Draw", exact: true }));
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.poll(() => bridge().getPathDraw()).toEqual([]);
  }

  async function clickAt(...points: TablePoint[]) {
    for (const point of points) {
      await userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, point),
        keys: "[MouseLeft]",
      });
    }
    await frames(1);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[gallery.path#river] the River tile shows 10.2 cm, and Draw with 15 starts a river 150 mm wide", async () => {
    await show("cm");
    await openRiver();
    const width = dialog().getByLabelText("Width");

    await expect.element(width).toHaveValue("10.2");
    await userEvent.fill(width, "15");
    await userEvent.click(dialog().getByRole("button", { name: "Draw", exact: true }));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.poll(() => bridge().getPathDraw()).toEqual([]);
    await clickAt({ x: -300, y: 0 }, { x: 300, y: 0 });
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => store.getState().terrain[0]?.size).toMatchObject({ width: 150 });
    expect(store.getState().terrain[0]?.kind).toBe("river");
  });

  it("[path-draw.points#backspace] clicks add points, one within 5 mm is skipped, and Backspace removes the last", async () => {
    await show();
    await drawRiver();

    await clickAt({ x: -300, y: 0 }, { x: -298, y: 3 }, { x: 0, y: 100 }, { x: 300, y: 0 });
    await userEvent.keyboard("{Backspace}");

    expect(bridge().getPathDraw()).toEqual([
      { x: -300, y: 0 },
      { x: 0, y: 100 },
    ]);
    expect(applied).toEqual([]);
    expect(bridge().getTerrainSelection()).toEqual([]);
  });

  it("[path-draw.points] the hint, the path so far, the pointer line and a crosshair show while drawing", async () => {
    await show();
    await expect.element(hint()).not.toBeInTheDocument();
    await drawRiver();

    await expect.element(hint()).toHaveTextContent(DRAW_HINT);
    expect(getComputedStyle(canvasElement()).cursor).toBe("crosshair");
    await clickAt({ x: -300, y: 0 }, { x: 0, y: 100 });
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, { x: 200, y: 0 }) });
    await frames(2);

    await expect.poll(() => drawnObject(PATH_DRAW_NAME)).toBeDefined();
    await expect.poll(() => drawnObject(PATH_DRAW_POINTER_NAME)?.visible).toBe(true);
  });

  it("[path-draw.finish#river] a double-click at (300, 1) adds the river at (0, 34) with one terrain.add, the only selected piece", async () => {
    await show();
    await drawRiver();
    await clickAt({ x: -300, y: 0 }, { x: 0, y: 100 });

    await userEvent.dblClick(canvasElement(), { position: pixelOf(view, { x: 300, y: 1 }) });

    await expect.poll(() => applied).toHaveLength(1);
    const [river] = store.getState().terrain;
    expect(applied[0]).toEqual({ type: "terrain.add", args: { piece: river } });
    expect(river).toEqual({
      id: expect.stringMatching(NEW_ID),
      kind: "river",
      position: { x: 0, y: 34 },
      facing: 0,
      size: {
        type: "path",
        width: 102,
        points: [
          { x: -300, y: -34 },
          { x: 0, y: 66 },
          { x: 300, y: -33 },
        ],
      },
    });
    expect(bridge().getTerrainSelection()).toEqual([river?.id]);
    expect(bridge().getPathDraw()).toBeNull();
    await expect.element(hint()).not.toBeInTheDocument();
  });

  it("[path-draw.finish] Enter with one point does nothing; with two it adds the path", async () => {
    await show();
    await drawRiver();
    await clickAt({ x: -300, y: 0 });

    await userEvent.keyboard("{Enter}");
    expect(applied).toEqual([]);
    expect(bridge().getPathDraw()).toEqual([{ x: -300, y: 0 }]);

    await clickAt({ x: 300, y: 0 });
    await userEvent.keyboard("{Enter}");
    expect(applied).toHaveLength(1);
    expect(bridge().getPathDraw()).toBeNull();
  });

  it("[path-draw.finish#escape] Escape cancels a river of 3 points: nothing applied, terrain mode still on", async () => {
    await show();
    await drawRiver();
    await clickAt({ x: -300, y: 0 }, { x: 0, y: 100 }, { x: 300, y: 0 });
    expect(bridge().getPathDraw()).toHaveLength(3);

    await userEvent.keyboard("{Escape}");

    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getPathDraw()).toBeNull();
    expect(bridge().getTerrainMode()).toBe(true);
  });

  it("[path-draw.finish] turning terrain mode off cancels the drawing; T and undo do nothing meanwhile", async () => {
    await show();
    await drawRiver();
    await clickAt({ x: -300, y: 0 }, { x: 300, y: 0 });

    await userEvent.keyboard("t");
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(bridge().getTerrainMode()).toBe(true);
    expect(bridge().getPathDraw()).toHaveLength(2);

    await userEvent.click(toolbarButton("Terrain"));

    expect(bridge().getTerrainMode()).toBe(false);
    expect(bridge().getPathDraw()).toBeNull();
    expect(bridge().commandCount()).toBe(0);
  });
});
