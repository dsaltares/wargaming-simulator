import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  unitOf as unitHolding,
} from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import type { Selection } from "#/logic/selection.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createClipboardStore, memoryStorage } from "#/renderer/clipboard-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { createDragStore } from "#/renderer/drag-store.ts";
import { MatTexturesProvider } from "#/renderer/mat-texture-context.tsx";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { createShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import { createSnapStore } from "#/renderer/snap-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTokensStore } from "#/renderer/tokens-store.ts";
import { createArmiesStore } from "#/renderer/triumph/armies-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { installTestBridge, type TestBridge } from "#/shell/test-bridge.ts";
import { loadFakeTexture } from "#test/browser/mat-texture-helpers.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
} from "#test/browser/view-helpers.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    releaseOutsideWindow: () => Promise<void>;
  }
}

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const [S1 = "", S5 = "", S6 = ""] = [0, 4, 5].map((i) => REGIMENT_STAND_IDS[i]);
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;

type Modifier = "Shift" | "Alt";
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

/** The regiment of `state.close-order#layout` and a one-stand unit holding `B` at (200, 0). */
function regimentAndB(): GameState {
  const regiment = regimentOfSeven();
  const b = standAt(B, SQUARE_25, 200, 0);
  return {
    ...regiment,
    stands: [...regiment.stands, b],
    units: [...regiment.units, unitHolding("UnitBXXXXXXXXXXXXXXXX", [B])],
  };
}

/** Which of the stands have their highlight drawn. */
function highlighted(...ids: string[]): string[] {
  return ids.filter((id) => getScene()?.getObjectByName(`stand-selected:${id}`)?.visible);
}

function rotateHandleShown(): boolean {
  return getScene()?.getObjectByName("rotate-handle")?.visible === true;
}

function unitLabelShown(): boolean {
  return document.querySelector<HTMLElement>('[data-testid="unit-label"]')?.hidden === false;
}

function boxElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="selection-box"]');
}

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
    const dice = createDiceStore();
    const terrain = createTerrainStore();
    const clipboard = createClipboardStore(memoryStorage());
    removeBridge = installTestBridge({
      store,
      camera,
      selection,
      measure,
      terrain,
      drag,
      dice,
      clipboard,
    });
    await render(
      <div style={{ width: 1280, height: 720 }}>
        <MatTexturesProvider matTextures={createMatTextures(loadFakeTexture)}>
          <TableView
            store={store}
            camera={camera}
            selection={selection}
            measure={measure}
            terrain={terrain}
            drag={drag}
            dice={dice}
            tokens={createTokensStore()}
            armies={createArmiesStore()}
            units={createUnitsStore(store)}
            snap={createSnapStore()}
            showDeployment={createShowDeploymentStore()}
            terrainCard={createTerrainCardStore()}
          />
        </MatTexturesProvider>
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
    await expect
      .poll(() => camera.getParams().focus.x, { timeout: 5000 })
      .toBeGreaterThan(start.focus.x + 100);
    // The unit starts beyond the right edge: only panning brings it inside the box.
    await expect.poll(() => over({ x: 600, y: 50 }).x, { timeout: 5000 }).toBeLessThan(1240);

    // Read in one go, between frames: the camera and the box both stepped in the last one.
    expect(camera.getParams().focus.x).toBeGreaterThan(start.focus.x);
    expectPixelNear(bridge().getSelectionBox()?.corner, over({ x: -400, y: 100 }));

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(selection.getSelection()).toEqual(unitsOf(A));
  });
});

describe("what a box catches", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, camera?: CameraParams) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    if (camera !== undefined) {
      bridge().setCamera(camera);
      await frames(2);
      view = await mountedCamera();
    }
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function unitOf(standId: string): string {
    return store.getState().units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
  }

  const unitsOf = (...standIds: string[]): Selection => ({
    kind: "units",
    ids: standIds.map(unitOf),
  });
  const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

  const over = (point: TablePoint) => pixelOf(view, point);

  async function withModifiers(modifiers: Modifier[], act: () => Promise<void>) {
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await act();
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  async function pressAndMove(from: TablePoint, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over(from), keys: "[MouseLeft>]" },
      { target, coords: over(to) },
    ]);
    await frames(2);
  }

  async function boxDrag(from: TablePoint, to: TablePoint, ...modifiers: Modifier[]) {
    await withModifiers(modifiers, async () => {
      await pressAndMove(from, to);
      await userEvent.pointer({ keys: "[/MouseLeft]" });
    });
  }

  async function clickStand(standId: string, ...modifiers: Modifier[]) {
    const at = store.getState().stands.find(({ id }) => id === standId)?.position;
    await withModifiers(modifiers, () =>
      userEvent.pointer({
        target: canvasElement(),
        coords: over(at ?? { x: 0, y: 0 }),
        keys: "[MouseLeft]",
      }),
    );
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  const threeUnits = () =>
    gameWith({ [A]: { x: 0, y: 0 }, [B]: { x: -200, y: 0 }, [C]: { x: 200, y: 0 } });

  it("[select.box-catch#units] a box selects the units it catches, in game order", async () => {
    await show(threeUnits());
    await clickStand(C);

    await boxDrag({ x: -300, y: 100 }, { x: 50, y: -100 });

    expect(bridge().getSelection()).toEqual(unitsOf(A, B));
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.box-catch#regiment] one caught stand selects its whole regiment", async () => {
    await show(regimentOfSeven());

    await boxDrag({ x: -20, y: -40 }, { x: 10, y: -70 });

    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [REGIMENT_UNIT_ID] });
    expect(bridge().commandCount()).toBe(0);
    await expect.poll(() => highlighted(...REGIMENT_STAND_IDS)).toEqual(REGIMENT_STAND_IDS);
  });

  it("[select.box-catch#alt] Alt boxes stands", async () => {
    await show(regimentOfSeven());
    await clickStand(S1);

    await boxDrag({ x: 70, y: -20 }, { x: 20, y: -45 }, "Alt");

    expect(bridge().getSelection()).toEqual(stands(S5, S6));
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.box-catch#empty] a box over nothing clears the selection", async () => {
    const game = createNewGame();
    await show(game);
    await clickStand(game.stands[0]?.id ?? "");
    expect(bridge().getSelection().ids).toHaveLength(1);

    await boxDrag({ x: -500, y: 300 }, { x: -300, y: 100 });

    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[select.box-catch#shift] Shift adds after the selection", async () => {
    await show(threeUnits());
    await clickStand(C);
    await clickStand(A, "Shift");
    expect(bridge().getSelection()).toEqual(unitsOf(C, A));

    await boxDrag({ x: -300, y: 100 }, { x: 50, y: -100 }, "Shift");

    expect(bridge().getSelection()).toEqual(unitsOf(C, A, B));
  });

  it("[select.box-catch#shift-kind] Shift with units replaces a stand selection", async () => {
    await show(regimentAndB());
    await clickStand(S1, "Alt");
    expect(bridge().getSelection()).toEqual(stands(S1));

    await boxDrag({ x: 150, y: 50 }, { x: 250, y: -50 }, "Shift");

    expect(bridge().getSelection()).toEqual(unitsOf(B));
  });

  it("[select.box-catch#screen] the box is a rectangle on screen", async () => {
    await show(gameWith({ [A]: { x: 0, y: 80 }, [B]: { x: 70, y: 70 } }), {
      focus: { x: 0, y: 0 },
      distance: 1000,
      yaw: 45,
      pitch: 0,
    });

    await boxDrag({ x: -100, y: 0 }, { x: 100, y: 0 });

    expect(bridge().getSelection()).toEqual(unitsOf(A));
  });

  it("[select.box-preview#live] the highlight follows the box; Escape restores it", async () => {
    await show(gameWith({ [A]: { x: 0, y: 0 }, [B]: { x: -200, y: 0 } }));
    await clickStand(B);
    await expect.poll(() => highlighted(A, B)).toEqual([B]);

    await pressAndMove({ x: -50, y: 50 }, { x: 50, y: -50 });

    await expect.poll(() => highlighted(A, B)).toEqual([A]);
    expect(bridge().getShownSelection()).toEqual(unitsOf(A));
    expect(bridge().getSelection()).toEqual(unitsOf(B));

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => highlighted(A, B)).toEqual([B]);
    expect(bridge().getShownSelection()).toEqual(unitsOf(B));
    expect(bridge().getSelection()).toEqual(unitsOf(B));
  });

  it("[select.box-preview#paused] stand tools pause during a box", async () => {
    const game = createNewGame();
    await show(game);
    const id = game.stands[0]?.id ?? "";
    await clickStand(id);
    await expect.poll(rotateHandleShown).toBe(true);

    await pressAndMove({ x: -100, y: 100 }, { x: 10, y: -10 });
    await userEvent.keyboard("e");
    await userEvent.keyboard("{Delete}");
    await frames(2);

    expect(rotateHandleShown()).toBe(false);
    expect(unitLabelShown()).toBe(false);
    expect(getComputedStyle(canvasElement()).cursor).toBe("default");
    expect(bridge().commandCount()).toBe(0);

    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().getSelection()).toEqual(unitsOf(id));
    await expect.poll(rotateHandleShown).toBe(true);
  });
});
