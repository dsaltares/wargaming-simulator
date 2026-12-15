import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "../../src/logic/camera.ts";
import type { RulerEnds } from "../../src/logic/measure.ts";
import { getScene } from "../../src/renderer/scene-access.ts";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const TABLE = { width: 1829, depth: 1219 };
const CLOSE_VIEW: CameraParams = { focus: { x: 0, y: 0 }, distance: 500, yaw: 0, pitch: 0 };
const POINTER_MM = 1;
const LIVE_MM = 2;
const EXACT_MM = 0.01;

function rect(id: string, x: number, y = 0) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y }, facing: 0 };
}

function round(id: string, x: number, y = 0) {
  return { id, base: { shape: "round", diameter: 25 }, position: { x, y }, facing: 0 };
}

function gameWith(...stands: ReturnType<typeof rect | typeof round>[]): GameState {
  return { table: TABLE, stands } as GameState;
}

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("the test bridge is not installed");
  }
  return found;
}

function ruler(): RulerEnds | null {
  return bridge().getMeasurement()?.ruler ?? null;
}

/** How far a ruler end is from a table point; infinite with no ruler. */
function offBy(end: "from" | "to", point: TablePoint): number {
  const at = ruler()?.[end];
  return at === undefined ? Number.POSITIVE_INFINITY : Math.hypot(at.x - point.x, at.y - point.y);
}

function label() {
  return page.getByTestId("measure-label");
}

function rulerDrawn(): boolean {
  return getScene()?.getObjectByName("measure-ruler") !== undefined;
}

describe("the ruler", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, options: { units?: "in" | "cm"; camera?: CameraParams }) {
    await resetTheme();
    if (options.units !== undefined) {
      localStorage.setItem("wargaming.units", `"${options.units}"`);
    }
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    if (options.camera !== undefined) {
      bridge().setCamera(options.camera);
      await frames(2);
      view = await mountedCamera();
    }
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
    await userEvent.keyboard("{KeyM}");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  }

  /** A left-drag over table points, released at the last one. */
  async function measure(from: TablePoint, ...through: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
      ...through.map((point) => ({ target, coords: pixelOf(view, point) })),
      { keys: "[/MouseLeft]" },
    ]);
    await frames(2);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it('[measure.ruler#points] point to point reads 4.0"', async () => {
    await show(gameWith(), { units: "in", camera: CLOSE_VIEW });

    await measure({ x: -50, y: 0 }, { x: 51.6, y: 0 });

    expect(offBy("from", { x: -50, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    expect(offBy("to", { x: 51.6, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    await expect.element(label()).toHaveTextContent('4.0"');
    expect(rulerDrawn()).toBe(true);
  });

  it('[measure.ruler#point-to-stand] a point to a round base ends on its edge and reads 4.0"', async () => {
    await show(gameWith(round(B, 100)), { units: "in", camera: CLOSE_VIEW });

    await measure({ x: -14.1, y: 0 }, { x: 100, y: 0 });

    expect(offBy("from", { x: -14.1, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    expect(offBy("to", { x: 87.5, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    await expect.element(label()).toHaveTextContent('4.0"');
  });

  it('[measure.ruler#edges] from inside A to B runs base edge to base edge and reads 3.5"', async () => {
    await show(gameWith(rect(A, 0), round(B, 114)), { units: "in" });

    await measure({ x: 5, y: 5 }, { x: 114, y: 0 });

    expect(offBy("from", { x: 12.5, y: 0 })).toBeLessThanOrEqual(EXACT_MM);
    expect(offBy("to", { x: 101.5, y: 0 })).toBeLessThanOrEqual(EXACT_MM);
    await expect.element(label()).toHaveTextContent('3.5"');
  });

  it("[measure.ruler#corners] corner to corner reads 10.6 cm", async () => {
    await show(gameWith(rect(A, 0), rect(B, 100, 100)), { units: "cm" });

    await measure({ x: 0, y: 0 }, { x: 100, y: 100 });

    expect(offBy("from", { x: 12.5, y: 12.5 })).toBeLessThanOrEqual(EXACT_MM);
    expect(offBy("to", { x: 87.5, y: 87.5 })).toBeLessThanOrEqual(EXACT_MM);
    await expect.element(label()).toHaveTextContent("10.6 cm");
  });

  it('[measure.ruler#same-stand] ending on the starting stand reads 0.0"', async () => {
    await show(gameWith(rect(A, 0)), { units: "in" });

    await measure({ x: 0, y: 0 }, { x: 5, y: 5 });

    await expect.element(label()).toHaveTextContent('0.0"');
  });

  it("[measure.ruler#live] the ruler follows the pointer while the button is held", async () => {
    await show(gameWith(rect(A, 0), round(B, 114)), {});
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 60, y: 40 }) },
    ]);
    await expect.poll(() => offBy("to", { x: 60, y: 40 })).toBeLessThanOrEqual(LIVE_MM);
    expect(bridge().getMeasurement()?.dragging).toBe(true);
    expect(rulerDrawn()).toBe(true);
    await expect.element(label()).toBeVisible();
    await userEvent.pointer({ target, coords: pixelOf(view, { x: 114, y: 0 }) });

    await expect.poll(() => offBy("to", { x: 101.5, y: 0 })).toBeLessThanOrEqual(EXACT_MM);
    expect(bridge().getMeasurement()?.dragging).toBe(true);
  });

  it("[measure.exclusive#no-move] left-dragging the selected stand measures and moves nothing", async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} />);
    view = await mountedCamera();
    const id = store.getState().stands[0]?.id ?? "";
    await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    expect(bridge().getSelection()).toEqual([id]);
    await userEvent.keyboard("{KeyM}");

    await measure({ x: 0, y: 0 }, { x: 300, y: 0 });

    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
    expect(bridge().getSelection()).toEqual([id]);
    expect(bridge().getMeasurement()?.shown?.tool).toBe("ruler");
    expect(rulerDrawn()).toBe(true);
  });

  it("[measure.ruler] the ruler and its label stay after release, the label over the ruler's midpoint, and go when the tool is off", async () => {
    await show(gameWith(rect(A, 0), round(B, 114)), { units: "in" });

    await measure({ x: 0, y: 0 }, { x: 114, y: 0 });
    await expect.element(label()).toBeVisible();
    expect(rulerDrawn()).toBe(true);
    const box = label().element().getBoundingClientRect();
    const canvas = canvasElement().getBoundingClientRect();
    const middle = pixelOf(view, { x: 57, y: 0 });
    expect(Math.abs(box.left + box.width / 2 - canvas.left - middle.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.top + box.height / 2 - canvas.top - middle.y)).toBeLessThanOrEqual(1);
    await userEvent.keyboard("{KeyM}");

    await expect.element(label()).not.toBeVisible();
    await expect.poll(rulerDrawn).toBe(false);
  });

  it("[measure.ruler] a ruler whose stand is gone is cleared", async () => {
    await show(gameWith(rect(A, 0), round(B, 114)), { units: "in" });
    await measure({ x: 0, y: 0 }, { x: 114, y: 0 });
    expect(ruler()).not.toBeNull();

    bridge().setGame(gameWith(rect(A, 0)));

    expect(bridge().getMeasurement()?.shown).toBeNull();
    await expect.poll(rulerDrawn).toBe(false);
  });

  it("[measure.clamp] a press off the table, or with Ctrl held, starts no ruler", async () => {
    await show(gameWith(), { camera: { ...CLOSE_VIEW, focus: { x: 800, y: 0 } } });

    await measure({ x: 1000, y: 0 }, { x: 800, y: 0 });
    expect(bridge().getMeasurement()?.shown).toBeNull();
    await userEvent.keyboard("{Control>}");
    await measure({ x: 700, y: 0 }, { x: 800, y: 0 });
    await userEvent.keyboard("{/Control}");

    expect(bridge().getMeasurement()?.shown).toBeNull();
    expect(rulerDrawn()).toBe(false);
  });

  it("[measure.lifetime] a click without moving clears the ruler", async () => {
    await show(gameWith(), { units: "in" });
    await measure({ x: -100, y: 0 }, { x: 100, y: 0 });
    expect(ruler()).not.toBeNull();

    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 300, y: 300 }),
      keys: "[MouseLeft]",
    });

    expect(bridge().getMeasurement()).toMatchObject({ tool: "ruler", shown: null });
  });
});
