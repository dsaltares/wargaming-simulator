import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import type { Selection } from "#/logic/selection.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createDragStore } from "#/renderer/drag-store.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { installTestBridge, type TestBridge } from "#/shell/test-bridge.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf, type ScreenPoint } from "./view-helpers.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    releaseOutsideWindow: () => Promise<void>;
  }
}

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const PIXEL_TOLERANCE = 1;

function rectStand(id: string, position: TablePoint): Stand {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position, facing: 0 } as Stand;
}

/** A game with one-stand units holding 25 × 25 mm rect stands, on the 6 × 4 ft table. */
function gameWith(stands: Record<string, TablePoint>): GameState {
  return tableWith(...Object.entries(stands).map(([id, at]) => rectStand(id, at)));
}

function bridge(): TestBridge {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge installed");
  }
  return found;
}

function expectPixelNear(actual: ScreenPoint | undefined, expected: ScreenPoint) {
  expect(Math.abs((actual?.x ?? Number.NaN) - expected.x)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  expect(Math.abs((actual?.y ?? Number.NaN) - expected.y)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
}

function boxElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="selection-box"]');
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("the selection box", () => {
  let store: AppStore;
  let view: Camera;
  let removeBridge: (() => void) | undefined;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    await mounted(game);
  }

  async function mounted(game: GameState) {
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  /** The ID of the unit holding the stand. */
  function unitOf(standId: string): string {
    return store.getState().units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
  }

  const unitsOf = (...standIds: string[]): Selection => ({
    kind: "units",
    ids: standIds.map(unitOf),
  });

  const over = (point: TablePoint) => pixelOf(view, point);

  /** Presses the left button over one table point and moves to the pixel over another. */
  async function pressAndMove(from: TablePoint, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over(from), keys: "[MouseLeft>]" },
      { target, coords: over(to) },
    ]);
  }

  async function clickStand(standId: string) {
    const at = store.getState().stands.find(({ id }) => id === standId)?.position;
    await userEvent.pointer({
      target: canvasElement(),
      coords: over(at ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    removeBridge?.();
    removeBridge = undefined;
  });

  it("[select.box#drawn] the box runs from the pressed point to the pointer", async () => {
    await show(createNewGame());
    const before = bridge().getCamera();

    await pressAndMove({ x: -500, y: 300 }, { x: -300, y: 100 });
    await frames(2);

    const box = bridge().getSelectionBox();
    expectPixelNear(box?.corner, over({ x: -500, y: 300 }));
    expectPixelNear(box?.pointer, over({ x: -300, y: 100 }));
    expect(boxElement()?.hidden).toBe(false);
    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getCamera()).toEqual(before);
  });

  it("the cursor stays default while a box passes over a stand", async () => {
    await show(gameWith({ [A]: { x: 0, y: 0 } }));

    await pressAndMove({ x: -100, y: 100 }, { x: 0, y: 0 });
    await frames(2);

    expect(getComputedStyle(canvasElement()).cursor).toBe("default");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(getComputedStyle(canvasElement()).cursor).toBe("grab");
  });

  it("[select.box#escape] Escape ends the box and keeps the selection", async () => {
    await show(gameWith({ [A]: { x: 0, y: 0 }, [B]: { x: -200, y: 0 } }));
    await clickStand(B);
    expect(bridge().getSelection()).toEqual(unitsOf(B));

    await pressAndMove({ x: -100, y: 100 }, { x: 100, y: -100 });
    await frames(2);
    expect(bridge().getSelectionBox()).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await frames(2);

    expect(bridge().getSelectionBox()).toBeNull();
    expect(boxElement()?.hidden).toBe(true);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(bridge().getSelection()).toEqual(unitsOf(B));
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.box#release-outside] releasing outside the window selects what the box caught", async () => {
    await show(gameWith({ [A]: { x: 0, y: 0 } }));

    await pressAndMove({ x: -100, y: 100 }, { x: 100, y: -100 });
    await frames(2);
    await commands.releaseOutsideWindow();

    await expect.poll(() => bridge().getSelection()).toEqual(unitsOf(A));
    await frames(2);
    expect(bridge().getSelectionBox()).toBeNull();
    expect(boxElement()?.hidden).toBe(true);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.box#off-table] a press beyond the table's edge starts a box", async () => {
    await show(gameWith({ [A]: { x: 890, y: 0 } }));

    await pressAndMove({ x: 930, y: 30 }, { x: 850, y: -30 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().getSelection()).toEqual(unitsOf(A));
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.box#edge-pan] the pressed corner stays on its table point while the view pans", async () => {
    const start: CameraParams = { focus: { x: -500, y: 0 }, distance: 1000, yaw: 0, pitch: 0 };
    const game = gameWith({ [A]: { x: 600, y: 50 } });
    store = createAppStore(game);
    const camera: CameraStore = createCameraStore();
    const selection = createSelectionStore();
    const measure = createMeasureStore(store.getState);
    const drag = createDragStore();
    removeBridge = installTestBridge({ store, camera, selection, measure, drag });
    await render(
      <div style={{ width: 1280, height: 720 }}>
        <TableView
          store={store}
          camera={camera}
          selection={selection}
          measure={measure}
          drag={drag}
          units={createUnitsStore()}
        />
      </div>,
    );
    await mounted(game);
    expect(canvasElement().getBoundingClientRect()).toMatchObject({ width: 1280, height: 720 });
    camera.setParams(start);
    await frames(2);

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: -400, y: 100 }), keys: "[MouseLeft>]" },
      { target, coords: { x: 1270, y: 360 } },
    ]);
    await wait(1000);

    // Read in one go, between frames: the camera and the box both stepped in the last one.
    expect(camera.getParams().focus.x).toBeGreaterThan(start.focus.x);
    expectPixelNear(bridge().getSelectionBox()?.corner, over({ x: -400, y: 100 }));

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(selection.getSelection()).toEqual(unitsOf(A));
  });
});
