import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  standAt as placedStand,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const SKIRMISH_ID = "skirmish-unit-000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const ROUND_25 = { shape: "round", diameter: 25 } as const;

/** A skirmish unit of round 25 mm stands `A` at (0, 0) facing 0 (first) and `B` at (50, 0) facing 900. */
function skirmishFacingApart(): GameState {
  return tableWithUnits({
    unit: unitOf(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
    stands: [placedStand(A, ROUND_25, 0), placedStand(B, ROUND_25, 50, 0, 900)],
  });
}

describe("dragging straight with Shift", () => {
  let store: AppStore;
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, units?: "in" | "cm") {
    await resetTheme();
    if (units !== undefined) {
      localStorage.setItem("wargaming.units", `"${units}"`);
    }
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  afterEach(async () => {
    unsubscribe();
    await userEvent.keyboard("{/Shift}{/Alt}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  function standAt(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  /** Where a stand is drawn: its `stand:<id>` object, as a table point. */
  function drawn(id: string): TablePoint {
    const object = getScene()?.getObjectByName(`stand:${id}`);
    if (object === undefined) {
      throw new Error(`No stand object for ${id}`);
    }
    return { x: object.position.x, y: -object.position.z };
  }

  /** How far a point is from where it should be, along the worse axis, in mm. */
  function offBy(actual: TablePoint, expected: TablePoint): number {
    return Math.max(Math.abs(actual.x - expected.x), Math.abs(actual.y - expected.y));
  }

  async function click(id: string) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, standAt(id)),
      keys: "[MouseLeft]",
    });
  }

  /** Presses the left button over a stand's centre and moves to the pixel over `to`. */
  async function grab(id: string, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

  /** `grab` with Shift (and the given extra modifier) held from before the press. */
  async function shiftGrab(id: string, to: TablePoint, alt = false) {
    await userEvent.keyboard(alt ? "{Alt>}{Shift>}" : "{Shift>}");
    await grab(id, to);
  }

  async function release() {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Shift}{/Alt}");
  }

  it("[drag.straight#ahead] the stand moves straight ahead to (0, 200) and one units.move places it", async () => {
    await show(newGame());

    await shiftGrab(NEW_GAME_STAND_ID, { x: 40, y: 200 });
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 0, y: 200 }))
      .toBeLessThanOrEqual(2);
    await release();

    expect(applied.map(({ type }) => type)).toEqual(["units.move"]);
    expect(offBy(standAt(NEW_GAME_STAND_ID), { x: 0, y: 200 })).toBeLessThanOrEqual(2);
  });

  it("[drag.straight#back] the stand moves straight back to (0, -100)", async () => {
    await show(newGame());

    await shiftGrab(NEW_GAME_STAND_ID, { x: -30, y: -100 });

    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 0, y: -100 }))
      .toBeLessThanOrEqual(2);
    expect(applied).toEqual([]);
  });

  it("[drag.straight#live] pressing and releasing Shift redraws the stand with the pointer still", async () => {
    await show(newGame());

    await grab(NEW_GAME_STAND_ID, { x: 40, y: 200 });
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 40, y: 200 }))
      .toBeLessThanOrEqual(2);
    await userEvent.keyboard("{Shift>}");
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 0, y: 200 }))
      .toBeLessThanOrEqual(2);
    await userEvent.keyboard("{/Shift}");
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 40, y: 200 }))
      .toBeLessThanOrEqual(2);

    expect(applied).toEqual([]);
    expect(standAt(NEW_GAME_STAND_ID)).toEqual({ x: 0, y: 0 });
  });

  it('[drag.straight#edge] the stand stops on its line at (902, 52) and the label reads 2.9"', async () => {
    await show(tableWith(placedStand(A, ROUND_25, 850, 0, 450)), "in");

    await shiftGrab(A, { x: 950, y: 100 });

    await expect.poll(() => offBy(drawn(A), { x: 902, y: 52 })).toBeLessThanOrEqual(1);
    await expect.element(page.getByTestId("move-label")).toHaveTextContent('2.9"');
    await frames(3);
    expect(offBy(drawn(A), { x: 902, y: 52 })).toBeLessThanOrEqual(1);
  });

  it("[drag.straight#group] A's facing moves A and B straight ahead with one units.move", async () => {
    await show(tableWith(placedStand(A, SQUARE_25, 0), placedStand(B, SQUARE_25, -200, 0, 900)));
    await click(A);
    await userEvent.keyboard("{Shift>}");
    await click(B);

    await grab(A, { x: 50, y: 100 });
    await release();

    expect(applied).toHaveLength(1);
    const [command] = applied;
    expect(command?.type).toBe("units.move");
    const unitIds = store.getState().units.map(({ id }) => id);
    expect(command?.type === "units.move" && [...command.args.unitIds].sort()).toEqual(
      unitIds.sort(),
    );
    expect(offBy(standAt(A), { x: 0, y: 100 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: -200, y: 100 })).toBeLessThanOrEqual(2);
  });

  it("[drag.straight#unit-facing] dragging B moves the skirmish unit along A's facing", async () => {
    await show(skirmishFacingApart());

    await shiftGrab(B, { x: 60, y: 130 });

    await expect.poll(() => offBy(drawn(A), { x: 0, y: 130 })).toBeLessThanOrEqual(2);
    expect(offBy(drawn(B), { x: 50, y: 130 })).toBeLessThanOrEqual(2);
  });

  it("[drag.straight#stand] Alt+Shift-dragging B moves it along its own facing with one stand.move", async () => {
    await show(skirmishFacingApart());

    await shiftGrab(B, { x: 150, y: 30 }, true);
    await expect.poll(() => offBy(drawn(B), { x: 150, y: 0 })).toBeLessThanOrEqual(2);
    await release();

    expect(applied.map(({ type }) => type)).toEqual(["stand.move"]);
    expect(applied[0]?.type === "stand.move" && applied[0].args.standId).toBe(B);
    expect(offBy(standAt(B), { x: 150, y: 0 })).toBeLessThanOrEqual(2);
    expect(standAt(A)).toEqual({ x: 0, y: 0 });
  });

  it("[drag.sideways#right] the stand moves straight right to (200, 0) and one units.move places it", async () => {
    await show(newGame());

    await shiftGrab(NEW_GAME_STAND_ID, { x: 200, y: 40 });
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 200, y: 0 }))
      .toBeLessThanOrEqual(2);
    await release();

    expect(applied.map(({ type }) => type)).toEqual(["units.move"]);
    expect(offBy(standAt(NEW_GAME_STAND_ID), { x: 200, y: 0 })).toBeLessThanOrEqual(2);
  });

  it("[drag.sideways#turned] a stand facing 450 moves across its facing to (90, -90)", async () => {
    await show(tableWith(placedStand(A, SQUARE_25, 0, 0, 450)));

    await shiftGrab(A, { x: 100, y: -80 });

    await expect.poll(() => offBy(drawn(A), { x: 90, y: -90 })).toBeLessThanOrEqual(2);
    expect(applied).toEqual([]);
  });

  it("[drag.sideways#tie] an even split keeps the stand on its facing line at (0, 100)", async () => {
    await show(newGame());

    await shiftGrab(NEW_GAME_STAND_ID, { x: 100, y: 100 });

    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 0, y: 100 }))
      .toBeLessThanOrEqual(2);
    expect(applied).toEqual([]);
  });

  it("[drag.sideways#switch] the stand switches from ahead to the right as the pointer moves", async () => {
    await show(newGame());

    await shiftGrab(NEW_GAME_STAND_ID, { x: 40, y: 200 });
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 0, y: 200 }))
      .toBeLessThanOrEqual(2);
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, { x: 200, y: 40 }) });
    await expect
      .poll(() => offBy(drawn(NEW_GAME_STAND_ID), { x: 200, y: 0 }))
      .toBeLessThanOrEqual(2);

    expect(applied).toEqual([]);
  });

  it("[drag.sideways#stand] Alt+Shift-dragging B steps it across its own facing with one stand.move", async () => {
    await show(skirmishFacingApart());

    await shiftGrab(B, { x: 70, y: -100 }, true);
    await expect.poll(() => offBy(drawn(B), { x: 50, y: -100 })).toBeLessThanOrEqual(2);
    await release();

    expect(applied.map(({ type }) => type)).toEqual(["stand.move"]);
    expect(applied[0]?.type === "stand.move" && applied[0].args.standId).toBe(B);
    expect(offBy(standAt(B), { x: 50, y: -100 })).toBeLessThanOrEqual(2);
    expect(standAt(A)).toEqual({ x: 0, y: 0 });
  });
});
