import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { overlapsAnother } from "@wargaming/core/model/overlap.ts";
import { standAt as placedStand, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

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

function selection(): readonly string[] {
  return window.__wargaming?.getSelection() ?? [];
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
    await userEvent.keyboard("{/Shift}");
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

  it("[drag.move#selects] dragging unselected A selects only A and moves it alone", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(B);
    expect(selection()).toEqual([B]);

    await grab(A, { x: 100, y: 100 });
    await release();

    expect(selection()).toEqual([A]);
    expect(applied).toHaveLength(1);
    expect(applied[0]?.type).toBe("stand.move");
    expect(window.__wargaming?.lastCommandType()).toBe("stand.move");
    expect(offBy(standAt(A), { x: 100, y: 100 })).toBeLessThanOrEqual(2);
    expect(standAt(B)).toEqual({ x: -200, y: 0 });
  });

  it("[drag.move#group] dragging A with A and B selected moves both as one group", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(A);
    await userEvent.keyboard("{Shift>}");
    await click(B);
    await userEvent.keyboard("{/Shift}");
    expect(selection()).toEqual([A, B]);

    await grab(A, { x: 100, y: 100 });
    await expect.poll(() => offBy(drawn(B), { x: -100, y: 100 })).toBeLessThanOrEqual(2);
    await release();

    expect(applied).toHaveLength(1);
    const [command] = applied;
    expect(command?.type).toBe("stands.move");
    expect(command?.type === "stands.move" && [...command.args.standIds].sort()).toEqual([A, B]);
    expect(offBy(standAt(A), { x: 100, y: 100 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: -100, y: 100 })).toBeLessThanOrEqual(2);
    expect(selection()).toEqual([A, B]);
  });

  it("[drag.move#shift-adds] Shift-dragging unselected A adds it and moves both", async () => {
    await show(gameWith({ id: A, x: 0 }, { id: B, x: -200 }));
    await click(B);

    await userEvent.keyboard("{Shift>}");
    await grab(A, { x: 100, y: 100 });
    await release();
    await userEvent.keyboard("{/Shift}");

    expect([...selection()].sort()).toEqual([A, B]);
    expect(applied).toHaveLength(1);
    const [command] = applied;
    expect(command?.type === "stands.move" && [...command.args.standIds].sort()).toEqual([A, B]);
    expect(offBy(standAt(A), { x: 100, y: 100 })).toBeLessThanOrEqual(2);
    expect(offBy(standAt(B), { x: -100, y: 100 })).toBeLessThanOrEqual(2);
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

    expect(applied.map(({ type }) => type)).toEqual(["stand.move"]);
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
});
