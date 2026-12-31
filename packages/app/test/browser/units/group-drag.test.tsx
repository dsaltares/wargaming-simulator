import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { overlapsAnother } from "@wargaming/core/model/overlap.ts";
import {
  LONE_SKIRMISH,
  standAt as placedStand,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  tableWith,
  tableWithUnits,
  unitOf as unitWith,
} from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  selectedStands,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const [S1 = "", S2 = "", S5 = "", S7 = ""] = [0, 1, 4, 6].map((i) => REGIMENT_STAND_IDS[i]);
const SKIRMISH_ID = "skirmish-unit-000000";

const ROUND_25 = { shape: "round", diameter: 25 } as const;

type Placed = { id: string; x: number; round?: boolean };

/** A game on the 6 × 4 ft table: 25 mm rect stands, or round ones 25 mm across, on y = 0. */
function gameWith(...placed: Placed[]): GameState {
  return tableWith(
    ...placed.map(({ id, x, round }) =>
      placedStand(
        id,
        round ? { shape: "round", diameter: 25 } : { shape: "rect", width: 25, depth: 25 },
        x,
      ),
    ),
  );
}

describe("dragging the selection", () => {
  let store: AppStore;
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState) {
    await resetTheme();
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

  /** The ID of the unit holding the stand. */
  function unitOf(standId: string): string {
    return store.getState().units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
  }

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

  /** The stands drawn with a swap-target outline. */
  function swapTargets(): string[] {
    return store
      .getState()
      .stands.map(({ id }) => id)
      .filter((id) => getScene()?.getObjectByName(`stand-swap-target:${id}`)?.visible === true);
  }

  /** How far a point is from where it should be, along the worse axis, in mm. */
  function offBy(actual: TablePoint, expected: TablePoint): number {
    return Math.max(Math.abs(actual.x - expected.x), Math.abs(actual.y - expected.y));
  }

  /** Whether the stand, where the game state has it, overlaps another stand. */
  function overlapping(id: string): boolean {
    const { stands } = store.getState();
    const stand = stands.find((each) => each.id === id);
    return (
      stand !== undefined &&
      overlapsAnother(
        stand,
        stands.filter((each) => each !== stand),
        store.getState(),
      )
    );
  }

  async function click(id: string) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, standAt(id)),
      keys: "[MouseLeft]",
    });
  }

  /** Presses the left button over a stand's centre and moves to the pixels over `points`. */
  async function grab(id: string, ...points: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      ...points.map((point) => ({ target, coords: pixelOf(view, point) })),
    ]);
  }

  async function release() {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  }

  it("[drag.move#selects] dragging unselected A selects only A's unit and moves it alone", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(B);
    expect(selectedStands()).toEqual([B]);

    await grab(A, { x: 100, y: 100 });
    await release();

    expect(selectedStands()).toEqual([A]);
    expect(applied).toHaveLength(1);
    expect(applied).toEqual([
      { type: "units.move", args: { unitIds: [unitOf(A)], by: expect.anything() } },
    ]);
    expect(window.__wargaming?.lastCommandType()).toBe("units.move");
    expect(offBy(standAt(A), { x: 100, y: 100 })).toBeLessThanOrEqual(2);
    expect(standAt(B)).toEqual({ x: -200, y: 0 });
  });

  it("[drag.move#group] dragging A with A and B selected moves both as one group", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(A);
    await userEvent.keyboard("{Shift>}");
    await click(B);
    await userEvent.keyboard("{/Shift}");
    expect(selectedStands()).toEqual([A, B]);

    await grab(A, { x: 100, y: 100 });
    await expect.poll(() => offBy(drawn(B), { x: -100, y: 100 })).toBeLessThanOrEqual(2);
    await release();

    expect(applied).toHaveLength(1);
    const [command] = applied;
    expect(command?.type).toBe("units.move");
    expect(command?.type === "units.move" && command.args.unitIds).toEqual([unitOf(A), unitOf(B)]);
    expect(offBy(standAt(A), { x: 100, y: 100 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: -100, y: 100 })).toBeLessThanOrEqual(2);
    expect(selectedStands()).toEqual([A, B]);
  });

  it("[drag.move#shift-adds] Shift-dragging unselected A adds it and moves both", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(B);

    await userEvent.keyboard("{Shift>}");
    await grab(A, { x: 0, y: 100 });
    await release();
    await userEvent.keyboard("{/Shift}");

    expect([...selectedStands()].sort()).toEqual([A, B]);
    expect(applied).toHaveLength(1);
    const [command] = applied;
    expect(command?.type === "units.move" && command.args.unitIds).toEqual([unitOf(B), unitOf(A)]);
    expect(offBy(standAt(A), { x: 0, y: 100 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: -200, y: 100 })).toBeLessThanOrEqual(2);
  });

  it("[drag.clamp#group] a group dragged past the east edge stops together", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: 100 }));
    await click(A);
    await userEvent.keyboard("{Shift>}");
    await click(B);
    await userEvent.keyboard("{/Shift}");

    await grab(A, { x: 950, y: 0 });
    await expect.poll(() => offBy(drawn(A), { x: 802, y: 0 })).toBeLessThanOrEqual(2);
    await expect.poll(() => offBy(drawn(B), { x: 902, y: 0 })).toBeLessThanOrEqual(2);
    await release();

    expect(offBy(standAt(A), { x: 802, y: 0 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: 902, y: 0 })).toBeLessThanOrEqual(2);
  });

  it("[drag.contact#rest] A is drawn and placed short of B under the pointer", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: 100, round: true }));

    await grab(A, { x: 100, y: 0 });
    await expect.poll(() => offBy(drawn(A), { x: 75, y: 0 })).toBeLessThanOrEqual(1);
    expect(standAt(A)).toEqual({ x: 0, y: 0 });
    await release();

    expect(applied.map(({ type }) => type)).toEqual(["units.move"]);
    expect(offBy(standAt(A), { x: 75, y: 0 })).toBeLessThanOrEqual(1);
    expect(overlapping(A)).toBe(false);
  });

  it("[drag.contact#jump] A is lifted over B to free table", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: 100, round: true }));

    await grab(A, { x: 100, y: 0 });
    await expect.poll(() => offBy(drawn(A), { x: 75, y: 0 })).toBeLessThanOrEqual(1);
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, { x: 200, y: 0 }) });
    await expect.poll(() => offBy(drawn(A), { x: 200, y: 0 })).toBeLessThanOrEqual(2);
    await release();

    expect(offBy(standAt(A), { x: 200, y: 0 })).toBeLessThanOrEqual(2);
  });

  it("[drag.contact#through] A passes over B and stops short of C", async () => {
    await show(
      gameWith({ id: A, x: 0 }, { id: B, x: 100, round: true }, { id: C, x: 200, round: true }),
    );

    await grab(A, { x: 200, y: 0 });
    await expect.poll(() => offBy(drawn(A), { x: 175, y: 0 })).toBeLessThanOrEqual(1);
    await release();

    expect(offBy(standAt(A), { x: 175, y: 0 })).toBeLessThanOrEqual(1);
    expect(overlapping(A)).toBe(false);
  });

  it("[drag.move#regiment] dragging S5 moves the whole regiment", async () => {
    await show(regimentOfSeven());

    await grab(S5, { x: 125, y: -25 });
    await release();

    expect(applied).toEqual([
      { type: "units.move", args: { unitIds: [REGIMENT_UNIT_ID], by: expect.anything() } },
    ]);
    expect(offBy(standAt(S1), { x: 100, y: 0 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(S7), { x: 100, y: -50 })).toBeLessThanOrEqual(2);
  });

  it("[drag.alt#stand] Alt-dragging A moves only A with one stand.move", async () => {
    await show(
      tableWithUnits({
        unit: unitWith(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
        stands: [placedStand(A, ROUND_25, 0), placedStand(B, ROUND_25, 50)],
      }),
    );
    await click(A);
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "units", ids: [SKIRMISH_ID] });

    await userEvent.keyboard("{Alt>}");
    await grab(A, { x: 0, y: 100 });
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(applied.map(({ type }) => type)).toEqual(["stand.move"]);
    expect(applied[0]?.type === "stand.move" && applied[0].args.standId).toBe(A);
    expect(offBy(standAt(A), { x: 0, y: 100 })).toBeLessThanOrEqual(2);
    expect(standAt(B)).toEqual({ x: 50, y: 0 });
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "stands", ids: [A] });
  });

  it("[drag.alt#close-order] Alt-dragging a regiment's stand moves nothing", async () => {
    await show(regimentOfSeven());

    await userEvent.keyboard("{Alt>}");
    await grab(S5, { x: 300, y: 0 });
    await expect.poll(() => offBy(drawn(S5), { x: 300, y: 0 })).toBeLessThanOrEqual(2);
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(applied).toEqual([]);
    await expect.poll(() => drawn(S5)).toEqual({ x: 25, y: -25 });
    expect(standAt(S5)).toEqual({ x: 25, y: -25 });
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "stands", ids: [S5] });
  });

  it("[drag.alt#close-order-several] several regiment stands neither move nor swap", async () => {
    await show(regimentOfSeven());
    await userEvent.keyboard("{Alt>}");
    await click(S1);
    await userEvent.keyboard("{Shift>}");
    await click(S2);
    await userEvent.keyboard("{/Shift}");
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "stands", ids: [S1, S2] });

    await grab(S1, { x: 25, y: -25 });
    await frames(3);
    const during = store.getState().stands.map(({ id }) => ({ id, at: drawn(id) }));
    const targets = swapTargets();
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(during).toEqual(
      store.getState().stands.map(({ id, position }) => ({ id, at: position })),
    );
    expect(targets).toEqual([]);
    expect(applied).toEqual([]);
  });

  it("[drag.swap#swap] Alt-dragging S1 onto S5 outlines S5 and swaps them", async () => {
    await show(regimentOfSeven());

    await userEvent.keyboard("{Alt>}");
    await grab(S1, { x: 25, y: -25 });
    await expect.poll(() => swapTargets()).toEqual([S5]);
    expect(offBy(drawn(S1), { x: 25, y: -25 })).toBeLessThanOrEqual(2);
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(applied).toEqual([
      { type: "unit.swap", args: { unitId: REGIMENT_UNIT_ID, a: S1, b: S5 } },
    ]);
    expect(standAt(S1)).toEqual({ x: 25, y: -25 });
    expect(standAt(S5)).toEqual({ x: 0, y: 0 });
    await expect.poll(() => drawn(S5)).toEqual({ x: 0, y: 0 });
    await expect.poll(() => swapTargets()).toEqual([]);
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "stands", ids: [S1] });
  });

  it("[drag.swap#escape] Escape cancels a swap", async () => {
    await show(regimentOfSeven());

    await userEvent.keyboard("{Alt>}");
    await grab(S1, { x: 25, y: -25 });
    await expect.poll(() => swapTargets()).toEqual([S5]);
    await userEvent.keyboard("{Escape}");
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(applied).toEqual([]);
    await expect.poll(() => drawn(S1)).toEqual({ x: 0, y: 0 });
    await expect.poll(() => swapTargets()).toEqual([]);
  });

  it("[drag.swap#other-unit] dropping on another unit's stand applies nothing", async () => {
    const regiment = regimentOfSeven();
    await show({
      ...regiment,
      stands: [...regiment.stands, placedStand(B, { shape: "rect", width: 25, depth: 25 }, 200)],
      units: [...regiment.units, unitWith(SKIRMISH_ID, [B], LONE_SKIRMISH)],
    });

    await userEvent.keyboard("{Alt>}");
    await grab(S1, { x: 200, y: 0 });
    await expect.poll(() => offBy(drawn(S1), { x: 200, y: 0 })).toBeLessThanOrEqual(2);
    await frames(3);
    const targets = swapTargets();
    await release();
    await userEvent.keyboard("{/Alt}");

    expect(targets).toEqual([]);
    expect(applied).toEqual([]);
    await expect.poll(() => drawn(S1)).toEqual({ x: 0, y: 0 });
  });
});
