import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import type { RulerEnds } from "../../src/logic/measure.ts";
import { clampToTable } from "../../src/logic/measure.ts";
import { getScene } from "../../src/renderer/scene-access.ts";
import {
  bridge,
  CLOSE_VIEW,
  dragOver,
  drawn,
  gameWith,
  label,
  type ShowOptions,
  showMeasuring,
  type TablePoint,
} from "./measure-helpers.tsx";
import { canvasElement, frames, pixelOf, tablePointAt, wheelAt } from "./view-helpers.ts";

const POINTER_MM = 1;
const LIVE_MM = 2;
const EXACT_MM = 0.01;
const EAST_EDGE_VIEW = { ...CLOSE_VIEW, focus: { x: 800, y: 0 } };

function ruler(): RulerEnds | null {
  return bridge().getMeasurement()?.ruler ?? null;
}

function offBy(at: TablePoint | undefined, point: TablePoint): number {
  return at === undefined ? Number.POSITIVE_INFINITY : Math.hypot(at.x - point.x, at.y - point.y);
}

function nothingDrawn(): boolean {
  return !drawn("measure-ruler") && !drawn("measure-ring");
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("measuring stays on the table, one measurement at a time", () => {
  let view: Camera;

  async function show(game: GameState, options: ShowOptions) {
    ({ view } = await showMeasuring(game, options));
  }

  async function press(at: TablePoint, ...through: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, at), keys: "[MouseLeft>]" },
      ...through.map((point) => ({ target, coords: pixelOf(view, point) })),
    ]);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it('[measure.clamp#edge] a ruler past the east edge stops at it and reads 4.5"', async () => {
    await show(gameWith(), { units: "in", camera: EAST_EDGE_VIEW });

    await dragOver(view, { x: 800, y: 0 }, { x: 1000, y: 0 });

    expect(offBy(ruler()?.from, { x: 800, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    expect(offBy(ruler()?.to, { x: 914.5, y: 0 })).toBeLessThanOrEqual(POINTER_MM);
    await expect.element(label()).toHaveTextContent('4.5"');
  });

  it("[measure.clamp#outside] a press off the table measures nothing", async () => {
    await show(gameWith(), { camera: EAST_EDGE_VIEW });

    await dragOver(view, { x: 1000, y: 0 }, { x: 800, y: 0 });

    expect(bridge().getMeasurement()?.shown).toBeNull();
    expect(drawn("measure-ruler")).toBe(false);
  });

  it("[measure.clamp#edge-pan] edge panning carries the free end along, clamped to the table", async () => {
    await show(createNewGame(), {
      camera: { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 },
    });
    const { width, height } = canvasElement().getBoundingClientRect();
    const edge = { x: width - 10, y: height / 2 };
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: -100, y: -100 }), keys: "[MouseLeft>]" },
      { target, coords: edge },
    ]);
    await wait(500);
    await expect.poll(() => bridge().getCamera().focus.x, { timeout: 5000 }).toBeGreaterThan(100);

    // Read in one go, between frames: the camera and the ruler both stepped in the last one.
    const under = tablePointAt(view, edge);
    expect(under).not.toBeNull();
    const table = bridge().getState().table;
    const expected = clampToTable(table, under ?? { x: 0, y: 0 });
    expect(bridge().getMeasurement()?.dragging).toBe(true);
    expect(offBy(ruler()?.to, expected)).toBeLessThanOrEqual(LIVE_MM);
    expect(offBy(ruler()?.from, { x: -100, y: -100 })).toBeLessThanOrEqual(LIVE_MM);
  });

  it("[measure.lifetime#stays] the ruler survives panning and zooming", async () => {
    await show(gameWith(), {});
    await dragOver(view, { x: -100, y: 0 }, { x: 100, y: 0 });
    const before = ruler();
    const start = bridge().getCamera();

    await userEvent.keyboard("{KeyW>}");
    await wait(500);
    await userEvent.keyboard("{/KeyW}");
    const { width, height } = canvasElement().getBoundingClientRect();
    wheelAt({ x: width / 2, y: height / 2 }, { deltaY: -100 });
    await frames(2);

    expect(bridge().getCamera().focus.y).toBeGreaterThan(start.focus.y);
    expect(bridge().getCamera().distance).toBeLessThan(start.distance);
    expect(offBy(ruler()?.from, before?.from ?? { x: 0, y: 0 })).toBeLessThanOrEqual(EXACT_MM);
    expect(offBy(ruler()?.to, before?.to ?? { x: 0, y: 0 })).toBeLessThanOrEqual(EXACT_MM);
    expect(offBy(ruler()?.from, { x: -100, y: 0 })).toBeLessThanOrEqual(LIVE_MM);
    expect(offBy(ruler()?.to, { x: 100, y: 0 })).toBeLessThanOrEqual(LIVE_MM);
    expect(drawn("measure-ruler")).toBe(true);
  });

  it("[measure.lifetime#replace] a new drag replaces the ruler", async () => {
    await show(gameWith(), {});
    await dragOver(view, { x: -100, y: 0 }, { x: 100, y: 0 });

    await dragOver(view, { x: 0, y: -200 }, { x: 0, y: 200 });

    expect(offBy(ruler()?.from, { x: 0, y: -200 })).toBeLessThanOrEqual(LIVE_MM);
    expect(offBy(ruler()?.to, { x: 0, y: 200 })).toBeLessThanOrEqual(LIVE_MM);
    expect(rulerMeshes()).toBe(1);
  });

  it("[measure.lifetime#click] a click clears and keeps the Ruler on", async () => {
    await show(gameWith(), {});
    await dragOver(view, { x: -100, y: 0 }, { x: 100, y: 0 });
    expect(ruler()).not.toBeNull();

    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 300, y: 300 }),
      keys: "[MouseLeft]",
    });

    expect(bridge().getMeasurement()).toMatchObject({ tool: "ruler", shown: null });
    await expect.poll(nothingDrawn).toBe(true);
  });

  it("[measure.lifetime#escape] Escape clears the ring, then leaves measure mode", async () => {
    await show(gameWith(), { key: "KeyR" });
    await dragOver(view, { x: 0, y: 0 }, { x: 100, y: 0 });
    expect(bridge().getMeasurement()?.shown?.tool).toBe("range");

    await userEvent.keyboard("{Escape}");

    expect(bridge().getMeasurement()).toMatchObject({ tool: "range", shown: null });
    await expect.poll(nothingDrawn).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(bridge().getMeasurement()).toBeNull();
  });

  it("[measure.lifetime#escape-drag] Escape cancels a drag; the release then shows nothing", async () => {
    await show(gameWith(), {});
    await dragOver(view, { x: -100, y: 0 }, { x: 100, y: 0 });
    await press({ x: 0, y: -200 }, { x: 0, y: 200 });
    await expect.poll(() => bridge().getMeasurement()?.dragging).toBe(true);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);

    expect(bridge().getMeasurement()).toMatchObject({
      tool: "ruler",
      shown: null,
      dragging: false,
    });
    expect(nothingDrawn()).toBe(true);
    await expect.element(label()).not.toBeVisible();
  });

  it("[measure.lifetime#off] turning the Ruler off, on, and switching to Range each clear", async () => {
    await show(gameWith(), {});
    await dragOver(view, { x: -100, y: 0 }, { x: 100, y: 0 });
    expect(ruler()).not.toBeNull();

    for (const name of ["Ruler", "Ruler", "Range"]) {
      await userEvent.click(page.getByRole("button", { name }));
      expect(bridge().getMeasurement()?.shown ?? null).toBeNull();
      await expect.poll(nothingDrawn).toBe(true);
    }
    expect(bridge().getMeasurement()?.tool).toBe("range");
  });
});

function rulerMeshes(): number {
  let count = 0;
  getScene()?.traverse((object) => {
    count += object.name === "measure-ruler" ? 1 : 0;
  });
  return count;
}
