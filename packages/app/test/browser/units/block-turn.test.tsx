import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { type Camera, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
  selectedStands,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const U1 = "unit-U1".padEnd(21, "0");
const U2 = "unit-U2".padEnd(21, "0");
const U3 = "unit-U3".padEnd(21, "0");

/** A close-order unit of 3 files of 25 × 25 mm stands facing 0, the first at (x, y). */
function rankOf(unitId: string, x: number, y: number): { unit: Unit; stands: Stand[] } {
  const stands = [0, 25, 50].map((dx, index) =>
    standAt(`${unitId.slice(0, 7)}-${index}`.padEnd(21, "0"), SQUARE_25, x + dx, y),
  );
  const unit = unitOf(
    unitId,
    stands.map(({ id }) => id),
    { type: "close-order", files: 3 },
  );
  return { unit, stands };
}

/** Where the block's rotate handle of `line()` is, and of `column()`. */
const LINE_HANDLE: TablePoint = { x: 75, y: -27.5 };
const COLUMN_HANDLE: TablePoint = { x: 25, y: -52.5 };

/** The units `U1` and `U2` of `state.wheel-frame#group`. */
function line(): GameState {
  return tableWithUnits(rankOf(U1, 0, 0), rankOf(U2, 100, 0));
}

/** The units `U1` and `U3` of `state.turn-units#column`. */
function column(): GameState {
  return tableWithUnits(rankOf(U1, 0, 0), rankOf(U3, 0, -25));
}

function handle(): Object3D | undefined {
  return getScene()?.getObjectByName("rotate-handle");
}

/** How many rotate handles are drawn. */
function handlesShown(): number {
  let shown = 0;
  getScene()?.traverseVisible((object) => {
    shown += object.name === "rotate-handle" ? 1 : 0;
  });
  return shown;
}

function handleOffFrom(expected: TablePoint): number {
  const object = handle();
  if (object?.visible !== true) {
    return Number.POSITIVE_INFINITY;
  }
  const at = object.getWorldPosition(new Vector3());
  return Math.hypot(at.x - expected.x, -at.z - expected.y);
}

/** Where each stand is drawn, to the mm, and its drawn facing in tenths. */
function drawn(id: string): [TablePoint, number] {
  const object = getScene()?.getObjectByName(`stand:${id}`);
  const x = Math.round(object?.position.x ?? Number.NaN);
  const y = Math.round(-(object?.position.z ?? Number.NaN));
  const facing = (Math.round((-(object?.rotation.y ?? Number.NaN) * 1800) / Math.PI) + 3600) % 3600;
  return [{ x: x + 0, y: y + 0 }, facing];
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

describe("turning several units together", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function standIds(): string[] {
    return store.getState().stands.map(({ id }) => id);
  }

  async function clickOn(id: string, modifier?: "Shift") {
    const stand = store.getState().stands.find((candidate) => candidate.id === id);
    if (modifier !== undefined) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    const coords = pixelOf(view, stand?.position ?? { x: Number.NaN, y: 0 });
    await userEvent.pointer({ target: canvasElement(), coords, keys: "[MouseLeft]" });
    if (modifier !== undefined) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  /**
   * Shows the game and selects both of its units, as a click and a Shift+click, then waits for
   * the block's handle at `handleAt`: the first unit's own handle shows until it replaces it.
   */
  async function showSelected(game: GameState, handleAt = LINE_HANDLE) {
    await show(game);
    const [first, second] = game.units;
    await clickOn(first?.standIds[0] ?? "");
    await clickOn(second?.standIds[0] ?? "", "Shift");
    expect(selectedStands()).toHaveLength(6);
    await expect.poll(handlesShown).toBe(1);
    await expect.poll(() => handleOffFrom(handleAt)).toBeLessThanOrEqual(0.5);
  }

  function overHandle(): ScreenPoint {
    const object = handle();
    if (object === undefined) {
      throw new Error("No rotate handle in the scene");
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
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[rotate.block-handle#line] two units side by side show one rotate handle at (75, -27.5)", async () => {
    await showSelected(line());

    expect(handleOffFrom(LINE_HANDLE)).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.block-handle#column] a column of two ranks shows its rotate handle at (25, -52.5)", async () => {
    await showSelected(column(), COLUMN_HANDLE);

    expect(handleOffFrom(COLUMN_HANDLE)).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.block-drag#quarter] dragging the handle to (-25, 0) applies one units.turn of 900", async () => {
    await showSelected(line());

    await turnTowards({ x: -25, y: 0 });
    await expect.poll(() => drawn(standIds()[0] ?? "")[1]).toBe(900);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.getHistory().commands).toEqual([
      { type: "units.turn", args: { unitIds: [U1, U2], turn: 900 } },
    ]);
    expect(store.getState().stands.map(({ position, facing }) => [position, facing])).toEqual([
      [{ x: 75, y: 75 }, 900],
      [{ x: 75, y: 50 }, 900],
      [{ x: 75, y: 25 }, 900],
      [{ x: 75, y: -25 }, 900],
      [{ x: 75, y: -50 }, 900],
      [{ x: 75, y: -75 }, 900],
    ]);
  });

  it("[rotate.block-drag#precision] the stands are drawn at 733, then 750 with Shift", async () => {
    await showSelected(line());
    const facings = () => standIds().map((id) => drawn(id)[1]);

    await turnTowards({ x: -25, y: -30 });
    await expect.poll(facings).toEqual([733, 733, 733, 733, 733, 733]);
    await userEvent.keyboard("{Shift>}");
    await expect.poll(facings).toEqual([750, 750, 750, 750, 750, 750]);

    expect(store.getState().stands.every(({ facing }) => facing === 0)).toBe(true);
    expect(commandCount()).toBe(0);
  });

  it("[rotate.block-drag#escape] Escape restores the stands and keeps both units selected", async () => {
    await showSelected(line());
    await turnTowards({ x: -25, y: 0 });
    await expect.poll(() => drawn(standIds()[0] ?? "")[1]).toBe(900);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(standIds().map(drawn)).toEqual([0, 25, 50, 100, 125, 150].map((x) => [{ x, y: 0 }, 0]));
    expect(commandCount()).toBe(0);
    expect(selectedStands()).toHaveLength(6);
  });

  it("[rotate.block-keys#line] E then Shift+Q apply units.turn 150 then -10", async () => {
    await showSelected(line());
    const facings = () => store.getState().stands.map(({ facing }) => facing);

    await userEvent.keyboard("{KeyE}");
    const afterE = facings();
    await userEvent.keyboard("{Shift>}{KeyQ}{/Shift}");

    expect(window.__wargaming?.getHistory().commands).toEqual([
      { type: "units.turn", args: { unitIds: [U1, U2], turn: 150 } },
      { type: "units.turn", args: { unitIds: [U1, U2], turn: -10 } },
    ]);
    expect(afterE).toEqual([150, 150, 150, 150, 150, 150]);
    expect(facings()).toEqual([140, 140, 140, 140, 140, 140]);
  });
});
