import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { NEW_GAME_STAND_ID, newGame } from "@wargaming/core/test/fixtures.ts";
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

describe("dragging straight with Shift", () => {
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

  /** Presses the left button over a stand's centre and moves to the pixel over `to`. */
  async function grab(id: string, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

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
});
