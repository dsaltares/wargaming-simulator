import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt as placedStand, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const RECT_40 = { shape: "rect", width: 40, depth: 20 } as const;

/** `snap.contact#front`: `A` at (0, 0) facing 0, `B` at (0, 50) facing 1800 (front edge on y 40). */
function frontToFront(): GameState {
  return tableWith(placedStand(A, RECT_40, 0, 0), placedStand(B, RECT_40, 0, 50, 1800));
}

describe("snapped drags", () => {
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
    await userEvent.keyboard("{/Control}{/Meta}");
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

  /** Presses the left button over a stand's centre and moves to the pixel over `to`. */
  async function grab(id: string, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

  async function drawnAt(id: string, expected: TablePoint) {
    await expect.poll(() => offBy(drawn(id), expected)).toBeLessThanOrEqual(0.1);
  }

  it('[snap.release#move] the label reads 1.2" and one units.move by (0, 30) leaves A at (0, 30)', async () => {
    await show(frontToFront(), "in");

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 0, y: 30 });
    await expect.element(page.getByTestId("move-label")).toHaveTextContent('1.2"');
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(applied).toEqual([
      {
        type: "units.move",
        args: { unitIds: [store.getState().units[0]?.id], by: { x: 0, y: 30 } },
      },
    ]);
    expect(standAt(A)).toEqual({ x: 0, y: 30 });
    expect(store.getState().stands.find(({ id }) => id === A)?.facing).toBe(0);
  });

  it("[snap.skip#keys] Ctrl, then Cmd, held mid-drag skips the snap, read live", async () => {
    await show(frontToFront());

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 0, y: 30 });
    await userEvent.keyboard("{Control>}");
    await drawnAt(A, { x: 2, y: 27 });
    await userEvent.keyboard("{/Control}");
    await drawnAt(A, { x: 0, y: 30 });
    await userEvent.keyboard("{Meta>}");
    await drawnAt(A, { x: 2, y: 27 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Meta}");

    expect(applied).toEqual([
      {
        type: "units.move",
        args: { unitIds: [store.getState().units[0]?.id], by: { x: 2, y: 27 } },
      },
    ]);
  });
});
