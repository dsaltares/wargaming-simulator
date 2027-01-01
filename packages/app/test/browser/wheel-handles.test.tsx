import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { type Camera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

/** The centre of each wheel handle drawn, left first. */
function wheelHandles(): TablePoint[] {
  return ["wheel-handle:left", "wheel-handle:right"].flatMap((name) => {
    const object = getScene()?.getObjectByName(name);
    if (object?.visible !== true) {
      return [];
    }
    const at = object.getWorldPosition(new Vector3());
    return [{ x: at.x, y: -at.z }];
  });
}

function offFrom(point: TablePoint | null | undefined, expected: TablePoint): number {
  return point === null || point === undefined
    ? Number.POSITIVE_INFINITY
    : Math.hypot(point.x - expected.x, point.y - expected.y);
}

function expectHandlesAt(left: TablePoint, right: TablePoint) {
  const [drawnLeft, drawnRight, ...more] = wheelHandles();
  expect(more).toEqual([]);
  expect(offFrom(drawnLeft, left)).toBeLessThanOrEqual(0.5);
  expect(offFrom(drawnRight, right)).toBeLessThanOrEqual(0.5);
}

describe("the wheel handles", () => {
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

  function positionOf(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  async function clickOn(id: string) {
    const coords = pixelOf(view, positionOf(id));
    await userEvent.pointer({ target: canvasElement(), coords, keys: "[MouseLeft]" });
  }

  it("[wheel.handles#paused] the Ruler hides the wheel handles until it is turned off", async () => {
    await show(createNewGame());
    await clickOn(store.getState().stands[0]?.id ?? "");
    await expect.poll(() => wheelHandles().length).toBe(2);

    await userEvent.keyboard("{KeyM}");
    expect(window.__wargaming?.getMeasurement()?.tool).toBe("ruler");

    await expect.poll(() => wheelHandles().length).toBe(0);

    await userEvent.keyboard("{KeyM}");

    await expect.poll(() => wheelHandles().length).toBe(2);
    expectHandlesAt({ x: -23.1, y: -23.1 }, { x: 23.1, y: -23.1 });
  });
});
